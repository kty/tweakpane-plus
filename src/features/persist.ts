import { fitShape, sameShape } from "../core/clone.js";
import type { Kit } from "../core/kit.js";
import type { ParamKey, Params } from "../core/types.js";
import type { Store } from "./store.js";

export interface StorageOptions {
  /** The params schema version stored with the session. Default 1. */
  version?: number;
  /** Carries stored values forward when `version` changed (renames, unit changes). */
  migrate?: (
    values: Record<string, unknown>,
    fromVersion: number,
  ) => Record<string, unknown>;
  /** Auto-save delay in ms. Default 300. Tab hide and unload flush immediately. */
  debounce?: number;
  /** Where to store. Default `localStorage`. */
  storage?: Storage;
  /** Rewrites the values about to be saved, e.g. to persist a stashed value instead of the live one. */
  beforeSave?: (values: Record<string, unknown>) => Record<string, unknown>;
}

/** The stored session: `tweakpane-plus:<id>:session`. */
export interface StoredSession {
  version: number;
  values: Record<string, unknown>;
}

export interface Session {
  /** True when a stored session was applied at start-up. */
  readonly restored: boolean;
  /**
   * Stores an empty session, so a reload lands on the code defaults rather
   * than booting into a preset; auto-save continues.
   */
  clear(): void;
  /** Removes the stored session and stops writing until reload. */
  forget(): void;
}

/**
 * Brings stored values in a payload up to the current schema and keeps only
 * what still fits: keys the tool still has, whose shape still matches. Shared
 * by sessions and presets.
 */
export function readValues<P extends Params>(
  kit: Kit<P>,
  stored: { version?: number; values?: unknown } | undefined,
  options: Pick<StorageOptions, "version" | "migrate">,
  include: (key: ParamKey<P>) => boolean,
): { values: Partial<P>; dropped: string[] } {
  const values: Partial<P> = {};
  const dropped: string[] = [];
  if (!stored || typeof stored.values !== "object" || stored.values === null)
    return { values, dropped };
  let raw = stored.values as Record<string, unknown>;
  const version = options.version ?? 1;
  const from = typeof stored.version === "number" ? stored.version : 1;
  if (from !== version && options.migrate) {
    try {
      raw = options.migrate({ ...raw }, from) ?? raw;
    } catch (error) {
      console.error(
        "[tweakpane-plus] migrate threw; using the stored values as they are:",
        error,
      );
    }
  }
  for (const key of Object.keys(raw)) {
    if (!kit.has(key)) {
      dropped.push(key);
      continue;
    }
    // Kept out on purpose (persist: false, presets: false): not news to the user.
    if (!include(key)) continue;
    const fallback = kit.defaults(key);
    if (!sameShape(raw[key], fallback)) {
      dropped.push(key);
      continue;
    }
    values[key] = fitShape(raw[key], fallback);
  }
  return { values, dropped };
}

/**
 * Auto-saves the session and restores it. Restore runs at install time: with
 * `createPane` that is before any control exists, so nothing flashes.
 */
export function installSession<P extends Params>(
  kit: Kit<P>,
  store: Store,
  options: StorageOptions,
  restoreWithEffects: boolean,
): Session {
  const version = options.version ?? 1;
  const delay = options.debounce ?? 300;
  const persisted = (key: ParamKey<P>) => kit.settings(key).persist !== false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let restored = false;

  const stored = store.read<StoredSession>("session");
  if (stored) {
    const { values } = readValues(kit, stored, options, persisted);
    if (Object.keys(values).length > 0) {
      kit.apply(values, {
        label: "Restore",
        source: "restore",
        commit: false,
        effects: restoreWithEffects,
      });
    }
    restored = true;
  }

  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!dirty) return;
    dirty = false;
    let values = kit.snapshot(persisted) as Record<string, unknown>;
    if (options.beforeSave) values = options.beforeSave(values);
    store.write("session", { version, values } satisfies StoredSession);
  };
  const schedule = () => {
    if (!store.enabled) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(save, delay);
  };

  kit.onCommit((commit) => {
    if (commit.source === "restore") return;
    if ((Object.keys(commit.diff) as ParamKey<P>[]).some(persisted)) schedule();
  });

  const doc = kit.pane.document;
  const win = doc.defaultView;
  const onHide = () => {
    if (doc.visibilityState === "hidden") save();
  };
  doc.addEventListener("visibilitychange", onHide);
  win?.addEventListener("pagehide", save);
  win?.addEventListener("beforeunload", save);
  kit.addDisposer(() => {
    save();
    doc.removeEventListener("visibilitychange", onHide);
    win?.removeEventListener("pagehide", save);
    win?.removeEventListener("beforeunload", save);
  });

  return {
    get restored() {
      return restored;
    },
    clear() {
      clearTimeout(timer);
      dirty = false;
      if (store.enabled)
        store.write("session", { version, values: {} } satisfies StoredSession);
    },
    forget() {
      clearTimeout(timer);
      dirty = false;
      store.remove("session");
      store.disable();
    },
  };
}
