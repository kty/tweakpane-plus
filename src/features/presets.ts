import type { ButtonApi, FolderApi } from "@tweakpane/core";
import type { ListBladeApi, Pane, TextBladeApi } from "tweakpane";
import { deepClone } from "../core/clone.js";
import type { Kit } from "../core/kit.js";
import type { ParamKey, Params } from "../core/types.js";
import { readValues, type StorageOptions } from "./persist.js";
import type { Store } from "./store.js";

/** Where a preset came from. Only saved presets can be removed. */
export type PresetSource = "saved" | "code" | "file";

export interface PresetInfo {
  name: string;
  source: PresetSource;
  /** `true` when applying it changes only the keys it names. */
  partial: boolean;
}

/** The stored library: `tweakpane-plus:<id>:presets`. */
export interface StoredPresets {
  version: number;
  presets: Record<string, { values: Record<string, unknown>; savedAt: number }>;
}

export interface PresetsApi {
  /** Saves the current values under a name (a full snapshot), and selects it. */
  save(name: string): boolean;
  /** Applies a preset through the pipeline: one undo entry, each effect once. */
  apply(name: string): boolean;
  /** Removes a saved preset. Built-in (code and file) presets cannot be removed. */
  remove(name: string): boolean;
  /** Every preset, in dropdown order. */
  list(): PresetInfo[];
  /** The selected preset's name, if any. */
  readonly selected: string | undefined;
}

interface Entry {
  name: string;
  source: PresetSource;
  partial: boolean;
  values: Record<string, unknown>;
  version?: number;
  savedAt: number;
}

const NONE = "";

/** How `applyValues` lands: by default as a preset, one undo entry, with a toast. */
export interface ApplyHow {
  source?: "preset" | "drop";
  commit?: boolean;
  effects?: boolean;
  /** Skips the success toast. Dropped keys are still reported. */
  quiet?: boolean;
}

export interface PresetsInternal<P extends Params> extends PresetsApi {
  /** Builds the Presets controls into a container. */
  mount(container: Pane | FolderApi): void;
  readonly mounted: boolean;
  /** Re-reads the library into the dropdown. */
  refresh(): void;
  /** Applies values as one undo entry, toasting what was dropped. */
  applyValues(
    values: Record<string, unknown>,
    partial: boolean,
    label: string,
    version?: number,
    how?: ApplyHow,
  ): void;
  /** Adds presets to the saved library (an imported bundle). */
  importSaved(
    presets: Record<string, Record<string, unknown>>,
    version: number,
  ): boolean;
  /** Runs with the container each time the Presets controls are built. */
  onMount(fn: (container: Pane | FolderApi) => void): void;
  entries(): Entry[];
  setSelected(name: string | undefined): void;
  addSource(source: Exclude<PresetSource, "saved">, presets: Entry[]): void;
}

/**
 * The preset library: saved snapshots (stored, removable), plus — from the
 * sharing features — read-only code recipes and a seed file. A saved preset
 * shadows a built-in one of the same name.
 */
export function installPresets<P extends Params>(
  kit: Kit<P>,
  store: Store,
  storage: Pick<StorageOptions, "version" | "migrate">,
): PresetsInternal<P> {
  const version = storage.version ?? 1;
  const inPresets = (key: ParamKey<P>) => kit.settings(key).presets !== false;
  const saved = new Map<string, Entry>();
  const builtIn: Record<Exclude<PresetSource, "saved">, Entry[]> = {
    code: [],
    file: [],
  };

  const stored = store.read<StoredPresets>("presets");
  if (stored && typeof stored.presets === "object" && stored.presets) {
    for (const [name, p] of Object.entries(stored.presets)) {
      if (!p || typeof p.values !== "object") continue;
      saved.set(name, {
        name,
        source: "saved",
        partial: false,
        values: p.values,
        version: stored.version,
        savedAt: p.savedAt ?? 0,
      });
    }
  }
  let selected: string | undefined = store.read<{ name?: string }>(
    "selected",
  )?.name;

  const views: Array<() => void> = [];
  const mountHooks: Array<(container: Pane | FolderApi) => void> = [];
  let mounted = false;

  /** Code first, then file, then saved by save time; later sources shadow earlier ones by name. */
  function entries(): Entry[] {
    const byName = new Map<string, Entry>();
    for (const e of builtIn.code) byName.set(e.name, e);
    for (const e of builtIn.file) byName.set(e.name, e);
    for (const e of [...saved.values()].sort((a, b) => a.savedAt - b.savedAt)) {
      byName.delete(e.name);
      byName.set(e.name, e);
    }
    return [...byName.values()];
  }
  const find = (name: string) => entries().find((e) => e.name === name);

  function persistLibrary(): boolean {
    const presets: StoredPresets["presets"] = {};
    for (const e of saved.values())
      presets[e.name] = { values: e.values, savedAt: e.savedAt };
    return store.write(
      "presets",
      { version, presets } satisfies StoredPresets,
      { explicit: true },
    );
  }

  function setSelected(name: string | undefined): void {
    selected = name;
    if (name === undefined) store.remove("selected");
    else store.write("selected", { name });
    refresh();
  }

  function refresh(): void {
    for (const update of views) update();
  }

  function applyValues(
    values: Record<string, unknown>,
    partial: boolean,
    label: string,
    from?: number,
    how: ApplyHow = {},
  ): void {
    const { values: fitted, dropped } = readValues(
      kit,
      { version: from ?? version, values },
      storage,
      inPresets,
    );
    let patch: Partial<P> = fitted;
    if (!partial) {
      // A full preset puts every preset-able key not named back to its default.
      patch = {};
      for (const key of kit.keys)
        if (inPresets(key)) patch[key] = kit.defaults(key);
      Object.assign(patch, fitted);
    }
    kit.apply(patch, {
      label,
      source: how.source ?? "preset",
      commit: how.commit,
      effects: how.effects,
    });
    if (dropped.length > 0) {
      kit.notify(
        `${label}: skipped ${dropped.join(", ")} (no longer in this tool)`,
        "preset",
      );
    } else if (!how.quiet) {
      kit.notify(label, "preset");
    }
  }

  const api: PresetsInternal<P> = {
    get mounted() {
      return mounted;
    },
    get selected() {
      return selected;
    },
    entries,
    setSelected,
    refresh,
    applyValues,
    addSource(source, presets) {
      builtIn[source] = presets;
      refresh();
    },
    importSaved(presets, from) {
      let at = Math.max(
        Date.now(),
        ...[...saved.values()].map((e) => e.savedAt + 1),
      );
      const before = new Map(saved);
      for (const [name, values] of Object.entries(presets)) {
        saved.set(name, {
          name,
          source: "saved",
          partial: false,
          values: deepClone(values),
          version: from,
          savedAt: at++,
        });
      }
      if (!persistLibrary()) {
        saved.clear();
        for (const [k, v] of before) saved.set(k, v);
        return false;
      }
      refresh();
      return true;
    },
    onMount(fn) {
      mountHooks.push(fn);
    },
    save(name) {
      const trimmed = name.trim();
      if (!trimmed) {
        kit.notify("Name the preset first", "preset");
        return false;
      }
      const values = kit.snapshot(inPresets) as Record<string, unknown>;
      const previous = saved.get(trimmed);
      saved.set(trimmed, {
        name: trimmed,
        source: "saved",
        partial: false,
        values: deepClone(values),
        version,
        savedAt: Math.max(
          Date.now(),
          ...[...saved.values()].map((e) => e.savedAt + 1),
        ),
      });
      if (!persistLibrary()) {
        if (previous) saved.set(trimmed, previous);
        else saved.delete(trimmed);
        return false;
      }
      setSelected(trimmed);
      kit.notify(
        previous ? `Updated preset “${trimmed}”` : `Saved preset “${trimmed}”`,
        "preset",
      );
      return true;
    },
    apply(name) {
      const entry = find(name);
      if (!entry) {
        kit.notify(`No preset “${name}”`, "preset");
        return false;
      }
      setSelected(name);
      applyValues(
        deepClone(entry.values),
        entry.partial,
        `Preset “${name}”`,
        entry.version,
      );
      return true;
    },
    remove(name) {
      const entry = saved.get(name);
      if (!entry) {
        if (find(name))
          kit.notify(`“${name}” is built in and can't be removed`, "preset");
        return false;
      }
      saved.delete(name);
      if (!persistLibrary()) {
        saved.set(name, entry);
        return false;
      }
      if (selected === name && !find(name)) setSelected(undefined);
      else refresh();
      kit.notify(`Removed preset “${name}”`, "preset");
      return true;
    },
    list() {
      return entries().map(({ name, source, partial }) => ({
        name,
        source,
        partial,
      }));
    },
    mount(container) {
      mounted = true;
      const state = { name: selected ?? "" };
      let muted = false;

      const nameField = container.addBlade({
        view: "text",
        label: "name",
        parse: (v: string) => String(v),
        value: state.name,
      }) as TextBladeApi<string>;
      nameField.on("change", (ev) => (state.name = ev.value));

      const list = container.addBlade({
        view: "list",
        label: "preset",
        options: [{ text: "—", value: NONE }],
        value: NONE,
      }) as ListBladeApi<string>;
      list.on("change", (ev) => {
        if (muted) return;
        if (ev.value === NONE) {
          setSelected(undefined);
          return;
        }
        state.name = ev.value;
        muted = true;
        nameField.value = ev.value;
        muted = false;
        api.apply(ev.value);
      });

      const save = container.addButton({ title: "Save" }) as ButtonApi;
      save.on("click", () => api.save(state.name || selected || ""));
      const update = container.addButton({ title: "Update" }) as ButtonApi;
      update.on("click", () => {
        if (!selected) kit.notify("Select a preset to update", "preset");
        else api.save(selected);
      });
      const remove = container.addButton({ title: "Remove" }) as ButtonApi;
      remove.on("click", () => {
        if (selected) api.remove(selected);
      });

      const render = () => {
        const all = entries();
        muted = true;
        list.options = [
          { text: "—", value: NONE },
          ...all.map((e) => ({
            text: e.source === "saved" ? e.name : `${e.name} (built in)`,
            value: e.name,
          })),
        ];
        list.value =
          selected && all.some((e) => e.name === selected) ? selected : NONE;
        muted = false;
        const isSaved = !!selected && saved.has(selected);
        update.disabled = !selected;
        remove.disabled = !isSaved;
      };
      views.push(render);
      for (const hook of mountHooks) hook(container);
      render();
    },
  };
  return api;
}
