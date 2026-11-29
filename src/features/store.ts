import type { ToastCategory } from "../core/types.js";

/**
 * Namespaced storage for one kit id. Every entry lives under
 * `tweakpane-plus:<id>:<part>` as JSON, so two tools served from the same
 * origin never share state.
 *
 * Failure policy: background writes (auto-save) that fail toast once and then
 * stop for the rest of the session; explicit writes (a preset save) toast
 * every time they fail.
 */
export interface Store {
  read<T>(part: string): T | undefined;
  write(
    part: string,
    value: unknown,
    options?: { explicit?: boolean },
  ): boolean;
  remove(part: string): void;
  /** Stops background writes until reload. */
  disable(): void;
  readonly enabled: boolean;
}

export function storageKey(id: string, part: string): string {
  return `tweakpane-plus:${id}:${part}`;
}

export function createStore(
  id: string,
  storage: Storage | undefined,
  notify: (message: string, category: ToastCategory) => void,
): Store {
  let backend: Storage | undefined = storage;
  if (!backend) {
    try {
      backend = globalThis.localStorage;
    } catch {
      backend = undefined;
    }
  }
  let enabled = true;
  let warned = false;

  const failBackground = () => {
    enabled = false;
    if (!warned) {
      warned = true;
      notify(
        "Saving is unavailable here (private mode or full storage). Changes won't survive a reload.",
        "storage",
      );
    }
  };

  return {
    get enabled() {
      return enabled;
    },
    read<T>(part: string): T | undefined {
      try {
        const raw = backend?.getItem(storageKey(id, part));
        return raw == null ? undefined : (JSON.parse(raw) as T);
      } catch {
        return undefined;
      }
    },
    write(part, value, options = {}) {
      if (!options.explicit && !enabled) return false;
      try {
        if (!backend) throw new Error("no storage");
        backend.setItem(storageKey(id, part), JSON.stringify(value));
        return true;
      } catch {
        if (options.explicit)
          notify("Couldn't save: storage is unavailable or full.", "storage");
        else failBackground();
        return false;
      }
    },
    remove(part) {
      try {
        backend?.removeItem(storageKey(id, part));
      } catch {
        // Nothing stored, or nothing reachable: either way, nothing to remove.
      }
    },
    disable() {
      enabled = false;
    },
  };
}

/** A Storage that lives in memory only: `storage: false` keeps presets for the session. */
export function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value)),
  };
}
