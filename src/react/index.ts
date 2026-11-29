import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { deepClone } from "../core/clone.js";
import type { ParamKey, Params } from "../core/types.js";
import {
  createPane,
  kitOf,
  type CreatePaneConfig,
  type PaneKit,
  type Ui,
} from "../create.js";

export interface UsePaneOptions<P extends Params> extends Omit<
  CreatePaneConfig<P>,
  "params" | "container"
> {
  /** Where the pane goes: an element or a ref to one. Default: Tweakpane's own floating wrapper. */
  container?: HTMLElement | RefObject<HTMLElement | null> | null;
  /**
   * A pane left alive under the same id (a hot reload that re-ran this module
   * without unmounting) is disposed and replaced. `false` throws instead, as
   * `createPane` does for a duplicate id.
   */
  hmr?: boolean;
}

/**
 * Same imperative code a vanilla sketch writes. May return a cleanup function,
 * run before the pane is disposed.
 */
export type PaneBuilder<P extends Params> = (
  kit: PaneKit<P>,
) => void | (() => void);

export interface PaneHandle<P extends Params> {
  /** The params object. One object for the component's whole life; read it in render loops. */
  params: P;
  /** The `ui` handle of the current pane. Methods throw before the pane has mounted. */
  ui: Ui<P>;
  /** The current pane, or `null` before mount and after unmount. */
  readonly pane: Ui<P>["pane"] | null;
  /** Re-renders this component when one param changes. */
  useParam<K extends ParamKey<P>>(key: K): P[K];
}

interface Store<P extends Params> {
  params: P;
  defaults: P;
  kit: PaneKit<P> | null;
  listeners: Map<string, Set<() => void>>;
  versions: Map<string, number>;
  snapshots: Map<string, { version: number; value: unknown }>;
  handle: PaneHandle<P>;
}

function createStore<P extends Params>(defaultParams: P): Store<P> {
  const store: Store<P> = {
    params: deepClone(defaultParams),
    defaults: deepClone(defaultParams),
    kit: null,
    listeners: new Map(),
    versions: new Map(),
    snapshots: new Map(),
    handle: null as unknown as PaneHandle<P>,
  };
  const current = (): PaneKit<P> => {
    if (!store.kit)
      throw new Error(
        "tweakpane-plus: the pane has not mounted yet (call ui methods from effects or events)",
      );
    return store.kit;
  };
  // A stable ui whose methods forward to whichever pane is mounted now.
  const ui = new Proxy({} as Ui<P>, {
    get(_, prop: string) {
      if (prop === "params") return store.params;
      const value = (current() as unknown as Record<string, unknown>)[prop];
      return value;
    },
  });
  store.handle = {
    params: store.params,
    ui,
    get pane() {
      return store.kit?.pane ?? null;
    },
    useParam: (key) => useStoreParam(store, key),
  };
  return store;
}

function bump<P extends Params>(store: Store<P>, keys: string[]): void {
  for (const key of keys) {
    store.versions.set(key, (store.versions.get(key) ?? 0) + 1);
    for (const listener of store.listeners.get(key) ?? []) listener();
  }
}

function useStoreParam<P extends Params, K extends ParamKey<P>>(
  store: Store<P>,
  key: K,
): P[K] {
  const [subscribe] = useState(() => (listener: () => void) => {
    let set = store.listeners.get(key);
    if (!set) store.listeners.set(key, (set = new Set()));
    set.add(listener);
    return () => set!.delete(listener);
  });
  // Colours and points are edited in place, so a snapshot is a copy per version.
  const getSnapshot = () => {
    const version = store.versions.get(key) ?? 0;
    const cached = store.snapshots.get(key);
    if (cached && cached.version === version) return cached.value as P[K];
    const value = deepClone(store.params[key]);
    store.snapshots.set(key, { version, value });
    return value;
  };
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function resolve(
  container: UsePaneOptions<Params>["container"],
): HTMLElement | undefined {
  if (!container) return undefined;
  if (container instanceof HTMLElement) return container;
  return container.current ?? undefined;
}

/**
 * Creates the pane on mount and disposes it on unmount. The params object is
 * created once and survives StrictMode's development double-mount, so values
 * set before the remount are kept, and only one pane exists afterwards.
 *
 * The builder and options are read when the pane mounts.
 */
export function usePane<P extends Params>(
  defaultParams: P,
  builder: PaneBuilder<P>,
  options: UsePaneOptions<P>,
): PaneHandle<P> {
  const [store] = useState(() => createStore(defaultParams));
  const latest = useRef({ builder, options });
  latest.current = { builder, options };

  useEffect(() => {
    const { builder, options } = latest.current;
    const { container, hmr, ...rest } = options;
    const kit = createPane<P>({
      ...rest,
      params: store.params,
      defaults: store.defaults,
      container: resolve(container),
      replaceExisting: hmr !== false,
    });
    store.kit = kit;
    const unsubscribe = kitOf(kit).onUpdate((keys) => bump(store, keys));
    // A restored session may have moved values since the first render.
    bump(store, Object.keys(store.params));
    let cleanup: void | (() => void);
    try {
      cleanup = builder(kit);
    } catch (error) {
      unsubscribe();
      kit.dispose();
      store.kit = null;
      throw error;
    }
    return () => {
      try {
        if (typeof cleanup === "function") cleanup();
      } finally {
        unsubscribe();
        kit.dispose();
        if (store.kit === kit) store.kit = null;
      }
    };
  }, [store]);

  return store.handle;
}

/** Subscribes a component to one param of a pane handle passed down as a prop. */
export function useParam<P extends Params, K extends ParamKey<P>>(
  handle: PaneHandle<P>,
  key: K,
): P[K] {
  return handle.useParam(key);
}
