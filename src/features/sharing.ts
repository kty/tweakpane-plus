import type { ButtonApi } from "@tweakpane/core";
import { isPlainObject } from "../core/clone.js";
import type { Kit } from "../core/kit.js";
import type { Params } from "../core/types.js";
import type { Session } from "./persist.js";
import type { PresetsInternal } from "./presets.js";

/** A code recipe: a patch by default, or with `partial: false` a full replacement. */
export interface PresetRecipe<P> {
  values: Partial<P>;
  /** `false` makes applying it put every param it does not name back to its default. */
  partial?: boolean;
}

/** Code-defined presets: `{ calm: { speed: 2 } }`, or `{ base: { values: {...}, partial: false } }`. */
export type PresetRecipes<P> = Record<string, Partial<P> | PresetRecipe<P>>;

/** The file an export writes and `presets.json` holds. */
export interface PresetBundle {
  format: "tweakpane-plus/presets";
  version: number;
  presets: Record<
    string,
    { values: Record<string, unknown>; partial?: boolean }
  >;
}

export interface SharingOptions<P> {
  /** Code recipes: read-only, applied as patches unless `partial: false`. */
  recipes?: PresetRecipes<P>;
  /** Relative URL of the seed bundle, or `false`. Default `"presets.json"`. */
  file?: string | false;
  /** `false` ignores files dropped on the window. */
  drop?: boolean;
  version: number;
}

export interface Sharing {
  /** The library as a bundle: seed-file presets plus saved ones (code recipes stay in code). Downloads it unless `download: false`. */
  export(options?: { download?: boolean }): PresetBundle;
  /** Settles once the seed file has loaded (or failed, silently). */
  readonly ready: Promise<void>;
}

function isRecipe(value: unknown): value is PresetRecipe<unknown> {
  if (!isPlainObject(value) || !isPlainObject(value.values)) return false;
  return Object.keys(value).every((k) => k === "values" || k === "partial");
}

type Parsed =
  | {
      kind: "bundle";
      version: number;
      presets: Record<
        string,
        { values: Record<string, unknown>; partial: boolean }
      >;
    }
  | {
      kind: "single";
      version: number;
      name?: string;
      values: Record<string, unknown>;
    };

/** Reads an exported bundle, a single preset, or a bare params object. */
export function parsePresets(json: unknown): Parsed | null {
  if (!isPlainObject(json)) return null;
  const version = typeof json.version === "number" ? json.version : 1;
  if (isPlainObject(json.presets)) {
    const presets: Record<
      string,
      { values: Record<string, unknown>; partial: boolean }
    > = {};
    for (const [name, entry] of Object.entries(json.presets)) {
      if (isRecipe(entry))
        presets[name] = {
          values: entry.values as Record<string, unknown>,
          partial: entry.partial === true,
        };
      else if (isPlainObject(entry))
        presets[name] = { values: entry, partial: false };
    }
    return { kind: "bundle", version, presets };
  }
  if (isPlainObject(json.values)) {
    return {
      kind: "single",
      version,
      name: typeof json.name === "string" ? json.name : undefined,
      values: json.values,
    };
  }
  return { kind: "single", version, values: json };
}

/**
 * Getting directions in and out: code recipes, a read-only seed bundle fetched
 * from a relative `presets.json` (so a sub-path deploy finds it), export,
 * and drag-and-drop of `.json` files. Also the boot rule: a restored session
 * wins; otherwise the last-selected preset; otherwise the most recent one.
 */
export function installSharing<P extends Params>(
  kit: Kit<P>,
  presets: PresetsInternal<P>,
  session: Session | null,
  options: SharingOptions<P>,
  bootWithEffects: boolean,
): Sharing {
  const win = kit.pane.document.defaultView;

  // Code recipes.
  const recipes = Object.entries(options.recipes ?? {}).map(([name, r]) => {
    const recipe = isRecipe(r) ? r : { values: r, partial: true };
    return {
      name,
      source: "code" as const,
      partial: recipe.partial !== false,
      values: recipe.values as Record<string, unknown>,
      version: options.version,
      savedAt: 0,
    };
  });
  if (recipes.length) presets.addSource("code", recipes);

  // Boot: decide now if we can, or once the seed file is in.
  let seeding = false;
  let touched = false;
  const stopWatching = kit.onCommit(() => (touched = true));
  let booted = !!session?.restored;
  const boot = (final: boolean) => {
    if (booted || touched || kit.disposed) return;
    const all = presets.entries();
    const wanted = presets.selected;
    let pick = wanted ? all.find((e) => e.name === wanted) : undefined;
    if (!pick && wanted && !final) return; // it may be in the seed file
    if (!pick) {
      // The most recent: the last saved, else the last seed-file preset. Partial
      // code recipes are tweaks rather than directions, so they never boot.
      const candidates = all.filter((e) => !(e.source === "code" && e.partial));
      const saved = candidates.filter((e) => e.source === "saved");
      if (!saved.length && !final && seeding) return; // the seed file may hold a later one
      pick = (saved.length ? saved : candidates).at(-1);
      if (!pick && !final) return;
    }
    booted = true;
    stopWatching();
    if (!pick) return;
    presets.setSelected(pick.name);
    presets.applyValues(
      pick.values,
      pick.partial,
      `Preset “${pick.name}”`,
      pick.version,
      {
        commit: false,
        effects: bootWithEffects || final,
        quiet: true,
      },
    );
  };

  // The seed file. Resolved against the document, so it follows a sub-path deploy.
  let ready: Promise<void> = Promise.resolve();
  if (options.file !== false && typeof fetch === "function") {
    let url: string | undefined;
    try {
      url = new URL(options.file ?? "presets.json", kit.pane.document.baseURI)
        .href;
    } catch {
      url = undefined;
    }
    if (url && /^https?:|^file:/.test(url)) {
      seeding = true;
      ready = fetch(url)
        .then((response) => (response.ok ? response.json() : undefined))
        .then((json) => {
          const parsed = parsePresets(json);
          if (kit.disposed || !parsed || parsed.kind !== "bundle") return;
          presets.addSource(
            "file",
            Object.entries(parsed.presets).map(([name, p]) => ({
              name,
              source: "file" as const,
              partial: p.partial,
              values: p.values,
              version: parsed.version,
              savedAt: 0,
            })),
          );
        })
        .catch(() => {
          // A missing or unreadable seed file is not an error worth a word.
        });
    }
  }
  boot(false);
  ready = ready.then(() => boot(true));

  // Export.
  const exportBundle = ({ download = true } = {}): PresetBundle => {
    const bundle: PresetBundle = {
      format: "tweakpane-plus/presets",
      version: options.version,
      presets: {},
    };
    for (const e of presets.entries()) {
      if (e.source === "code") continue;
      bundle.presets[e.name] = e.partial
        ? { values: e.values, partial: true }
        : { values: e.values };
    }
    if (download) {
      try {
        const blob = new Blob([JSON.stringify(bundle, null, 2) + "\n"], {
          type: "application/json",
        });
        const href = URL.createObjectURL(blob);
        const a = kit.pane.document.createElement("a");
        a.href = href;
        a.download = "presets.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 0);
        kit.notify(
          `Exported ${Object.keys(bundle.presets).length} presets`,
          "preset",
        );
      } catch {
        kit.notify("Couldn't export presets here", "preset");
      }
    }
    return bundle;
  };
  presets.onMount((container) => {
    const button = container.addButton({ title: "Export" }) as ButtonApi;
    button.on("click", () => exportBundle());
  });

  // Drag and drop.
  if (options.drop !== false && win) {
    const hasFiles = (e: DragEvent) =>
      !!e.dataTransfer && [...(e.dataTransfer.types ?? [])].includes("Files");
    const onDragOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      const file = [...(e.dataTransfer?.files ?? [])].find((f) =>
        f.name.toLowerCase().endsWith(".json"),
      );
      if (!file) return;
      e.preventDefault();
      void file.text().then((text) => {
        if (kit.disposed) return;
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          kit.notify(`Couldn't read ${file.name}: not valid JSON`, "preset");
          return;
        }
        const parsed = parsePresets(json);
        // A bare object that names none of the params (package.json, say) is not a preset.
        if (
          !parsed ||
          (parsed.kind === "single" &&
            !Object.keys(parsed.values).some((k) => kit.has(k)))
        ) {
          kit.notify(`Couldn't read ${file.name}: not a preset`, "preset");
          return;
        }
        if (parsed.kind === "bundle") {
          const values = Object.fromEntries(
            Object.entries(parsed.presets).map(([n, p]) => [n, p.values]),
          );
          const count = Object.keys(values).length;
          if (presets.importSaved(values, parsed.version)) {
            kit.notify(
              `Imported ${count} preset${count === 1 ? "" : "s"} from ${file.name}`,
              "preset",
            );
          }
          return;
        }
        presets.applyValues(
          parsed.values,
          false,
          `Dropped “${parsed.name ?? file.name}”`,
          parsed.version,
          {
            source: "drop",
          },
        );
      });
    };
    win.addEventListener("dragover", onDragOver);
    win.addEventListener("drop", onDrop);
    kit.addDisposer(() => {
      win.removeEventListener("dragover", onDragOver);
      win.removeEventListener("drop", onDrop);
    });
  }

  return {
    export: exportBundle,
    get ready() {
      return ready;
    },
  };
}
