import {
  createPane,
  deepClone,
  kitOf
} from "./chunk-SCRX3NTT.js";
import "./chunk-HZKOKXEI.js";

// src/react/index.ts
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore
} from "react";
function createStore(defaultParams) {
  const store = {
    params: deepClone(defaultParams),
    defaults: deepClone(defaultParams),
    kit: null,
    listeners: /* @__PURE__ */ new Map(),
    versions: /* @__PURE__ */ new Map(),
    snapshots: /* @__PURE__ */ new Map(),
    handle: null
  };
  const current = () => {
    if (!store.kit)
      throw new Error(
        "tweakpane-plus: the pane has not mounted yet (call ui methods from effects or events)"
      );
    return store.kit;
  };
  const ui = new Proxy({}, {
    get(_, prop) {
      if (prop === "params") return store.params;
      const value = current()[prop];
      return value;
    }
  });
  store.handle = {
    params: store.params,
    ui,
    get pane() {
      return store.kit?.pane ?? null;
    },
    useParam: (key) => useStoreParam(store, key)
  };
  return store;
}
function bump(store, keys) {
  for (const key of keys) {
    store.versions.set(key, (store.versions.get(key) ?? 0) + 1);
    for (const listener of store.listeners.get(key) ?? []) listener();
  }
}
function useStoreParam(store, key) {
  const [subscribe] = useState(() => (listener) => {
    let set = store.listeners.get(key);
    if (!set) store.listeners.set(key, set = /* @__PURE__ */ new Set());
    set.add(listener);
    return () => set.delete(listener);
  });
  const getSnapshot = () => {
    const version = store.versions.get(key) ?? 0;
    const cached = store.snapshots.get(key);
    if (cached && cached.version === version) return cached.value;
    const value = deepClone(store.params[key]);
    store.snapshots.set(key, { version, value });
    return value;
  };
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
function resolve(container) {
  if (!container) return void 0;
  if (container instanceof HTMLElement) return container;
  return container.current ?? void 0;
}
function usePane(defaultParams, builder, options) {
  const [store] = useState(() => createStore(defaultParams));
  const latest = useRef({ builder, options });
  latest.current = { builder, options };
  useEffect(() => {
    const { builder: builder2, options: options2 } = latest.current;
    const { container, hmr, ...rest } = options2;
    const kit = createPane({
      ...rest,
      params: store.params,
      defaults: store.defaults,
      container: resolve(container),
      replaceExisting: hmr !== false
    });
    store.kit = kit;
    const unsubscribe = kitOf(kit).onUpdate((keys) => bump(store, keys));
    bump(store, Object.keys(store.params));
    let cleanup;
    try {
      cleanup = builder2(kit);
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
function useParam(handle, key) {
  return handle.useParam(key);
}
export {
  usePane,
  useParam
};
//# sourceMappingURL=react.js.map