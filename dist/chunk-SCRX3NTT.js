import {
  createToast,
  useStyles
} from "./chunk-HZKOKXEI.js";

// src/core/clone.ts
function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function deepClone(value) {
  if (Array.isArray(value)) return value.map((v) => deepClone(v));
  if (isPlainObject(value)) {
    const out = {};
    for (const k of Object.keys(value)) out[k] = deepClone(value[k]);
    return out;
  }
  return value;
}
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (isPlainObject(a)) {
    if (!isPlainObject(b)) return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(
      (k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k])
    );
  }
  return false;
}
function sameShape(stored, fallback) {
  if (Array.isArray(fallback)) return Array.isArray(stored);
  if (isPlainObject(fallback)) {
    if (!isPlainObject(stored)) return false;
    return Object.keys(fallback).every(
      (k) => k in stored && sameShape(stored[k], fallback[k])
    );
  }
  if (fallback === null) return stored === null;
  return typeof stored === typeof fallback && !isPlainObject(stored) && !Array.isArray(stored);
}
function fitShape(stored, fallback) {
  if (isPlainObject(fallback) && isPlainObject(stored)) {
    const out = {};
    for (const k of Object.keys(fallback))
      out[k] = fitShape(stored[k], fallback[k]);
    return out;
  }
  return deepClone(stored);
}

// src/core/walk.ts
function isBinding(api) {
  return typeof api === "object" && api !== null && "key" in api && "refresh" in api && "controller" in api;
}
function bindingTarget(binding) {
  const value = binding.controller.value;
  const b = value?.binding;
  const target = b?.["target"];
  const readonly = !b || typeof b["write"] !== "function";
  return { object: target?.obj_, readonly };
}
function walk(root) {
  const containers = [];
  const tabs = [];
  const bindings = [];
  const visit = (node) => {
    if (isBinding(node)) {
      const binding = node;
      const { object, readonly } = bindingTarget(binding);
      bindings.push({ binding, object, key: binding.key, readonly });
      return;
    }
    if (Array.isArray(node.pages)) {
      tabs.push(node);
      node.pages.forEach((page) => visit(page));
      return;
    }
    if (Array.isArray(node.children)) {
      containers.push(node);
      node.children.forEach((child) => visit(child));
    }
  };
  visit(root);
  return { containers, tabs, bindings };
}

// src/features/panel.ts
var SMALL_SCREEN = "(max-width: 640px)";
function installMobileCollapse(kit, query) {
  const win = kit.pane.document.defaultView;
  const small = () => {
    try {
      return !!win?.matchMedia?.(query).matches;
    } catch {
      return false;
    }
  };
  if (small()) {
    for (const c of walk(kit.pane).containers)
      if (c !== kit.pane && "expanded" in c) c.expanded = false;
  }
  kit.transformParams((options, kind) => {
    if (kind !== "folder" || !small()) return { options };
    return { options: { ...options, expanded: false } };
  });
}
function togglePanel(kit, mode, className) {
  if (mode === "pane") {
    kit.pane.hidden = !kit.pane.hidden;
    return;
  }
  kit.pane.element.parentElement?.classList.toggle(className);
}

// src/features/keyboard.ts
var NOT_TEXT = /* @__PURE__ */ new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "range",
  "color",
  "file",
  "image"
]);
function isTyping(target = globalThis.document?.activeElement) {
  if (!target || typeof target.closest !== "function")
    return false;
  const el = target;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT")
    return !NOT_TEXT.has(
      (el.type || "text").toLowerCase()
    );
  if (el.isContentEditable) return true;
  const editable = el.closest("[contenteditable]");
  return !!editable && editable.getAttribute("contenteditable") !== "false";
}
function parse(combo) {
  const parts = combo.toLowerCase().split("+").map((p) => p.trim());
  const key = parts.pop() ?? "";
  return {
    key,
    mod: parts.includes("mod") || parts.includes("ctrl") || parts.includes("cmd") || parts.includes("meta"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt") || parts.includes("option")
  };
}
function matches(event, shortcut) {
  if (!shortcut) return false;
  const combos = Array.isArray(shortcut) ? shortcut : [shortcut];
  const key = event.key.toLowerCase();
  const mod = event.metaKey || event.ctrlKey;
  return combos.some((c) => {
    const want = parse(c);
    return want.key === key && want.mod === mod && want.shift === event.shiftKey && want.alt === event.altKey;
  });
}
function onShortcut(win, handler) {
  const listener = (event) => {
    if (event.defaultPrevented || isTyping(event.target)) return;
    if (handler(event)) event.preventDefault();
  };
  win.addEventListener("keydown", listener);
  return () => win.removeEventListener("keydown", listener);
}
function installKeyboard(kit, history, options) {
  const undo = options.undo ?? "mod+z";
  const redo = options.redo ?? ["mod+shift+z", "mod+y"];
  const hide = options.hide ?? "h";
  const win = kit.pane.document.defaultView;
  if (!win) return;
  kit.addDisposer(
    onShortcut(win, (event) => {
      if (history && matches(event, undo)) return history.undo(), true;
      if (history && matches(event, redo)) return history.redo(), true;
      if (matches(event, hide)) {
        togglePanel(
          kit,
          options.hideMode ?? "pane",
          options.hideClass ?? "tpp-hidden"
        );
        return true;
      }
      return false;
    })
  );
}

// src/create.ts
import { Pane } from "tweakpane";

// src/core/kit.ts
var live = /* @__PURE__ */ new Map();
var Kit = class {
  id;
  pane;
  params;
  debug;
  defaults_;
  /** The last value the pipeline accepted for each key; human edits are confirmed against it. */
  committed_;
  settings_ = /* @__PURE__ */ new Map();
  keyOrder_ = /* @__PURE__ */ new Map();
  bindingKeys_ = /* @__PURE__ */ new WeakMap();
  bindings_ = /* @__PURE__ */ new Map();
  trackedBindings_ = [];
  folders_ = [];
  wrapped_ = /* @__PURE__ */ new WeakSet();
  bindingHooks_ = [];
  folderHooks_ = [];
  updateHooks_ = [];
  commitHooks_ = [];
  transforms_ = [];
  disposers_ = [];
  muted_ = 0;
  gesture_ = null;
  txn_ = null;
  disposed_ = false;
  /** Replaced by the toast feature; until then messages go to the console in debug mode. */
  notify = (message) => {
    if (this.debug) console.info(`[tweakpane-plus] ${message}`);
  };
  constructor(config) {
    if (!config.id)
      throw new Error(
        "tweakpane-plus: `id` is required (it namespaces stored state)."
      );
    const existing = live.get(config.id);
    if (existing && config.replace) {
      console.warn(
        `[tweakpane-plus] replacing the live pane "${config.id}" (left behind by a hot reload?)`
      );
      existing.dispose();
    } else if (existing) {
      throw new Error(
        `tweakpane-plus: a pane with id "${config.id}" already exists. Each tool needs its own id, or dispose the old one first.`
      );
    }
    live.set(config.id, this);
    this.id = config.id;
    this.pane = config.pane;
    this.params = config.params;
    this.debug = config.debug ?? false;
    this.defaults_ = deepClone(config.defaults ?? config.params);
    this.committed_ = deepClone(config.params);
    if (config.keys) {
      for (const key of Object.keys(config.keys)) {
        this.declare(key, config.keys[key]);
      }
    }
    this.onChange_ = this.onChange_.bind(this);
    this.pane.on("change", this.onChange_);
  }
  // ── Params, defaults, settings ────────────────────────────────────────────
  /** The param keys the kit manages: those present in the defaults. */
  get keys() {
    return Object.keys(this.defaults_);
  }
  has(key) {
    return Object.prototype.hasOwnProperty.call(this.defaults_, key);
  }
  defaults(key) {
    return deepClone(key === void 0 ? this.defaults_ : this.defaults_[key]);
  }
  /** A deep clone of the current values. */
  snapshot(filter) {
    const out = {};
    for (const key of this.keys) {
      if (!filter || filter(key)) out[key] = deepClone(this.params[key]);
    }
    return out;
  }
  settings(key) {
    return this.settings_.get(key) ?? {};
  }
  /** Merges settings for a key over what was declared before. */
  declare(key, settings) {
    this.settings_.set(key, { ...this.settings_.get(key), ...settings });
    if (!this.keyOrder_.has(key)) this.keyOrder_.set(key, this.keyOrder_.size);
  }
  // ── Seams for features ────────────────────────────────────────────────────
  /** Row-decorator seam. Replays bindings already tracked. */
  onBinding(hook) {
    this.bindingHooks_.push(hook);
    for (const [b, k, o] of this.trackedBindings_) hook(b, k, o);
  }
  /** Folder seam. Replays folders already added through the kit. */
  onFolder(hook) {
    this.folderHooks_.push(hook);
    for (const [f, o] of this.folders_) hook(f, o);
  }
  onUpdate(hook) {
    this.updateHooks_.push(hook);
    return () => remove(this.updateHooks_, hook);
  }
  /** Commit-listener seam: one call per finished change, whatever its source. */
  onCommit(hook) {
    this.commitHooks_.push(hook);
    return () => remove(this.commitHooks_, hook);
  }
  /** Lets a feature consume kit-only options before Tweakpane sees them. */
  transformParams(transform) {
    this.transforms_.push(transform);
  }
  addDisposer(fn) {
    this.disposers_.push(fn);
  }
  get disposed() {
    return this.disposed_;
  }
  // ── Interception ──────────────────────────────────────────────────────────
  /**
   * Wraps `addBinding` / `addFolder` / `addTab` on this one container instance,
   * and every container it hands back. Tweakpane's classes are not modified:
   * the wrappers are own properties, removed again on dispose.
   */
  wrap(container) {
    if (this.wrapped_.has(container)) return;
    this.wrapped_.add(container);
    const c = container;
    const origBinding = container.addBinding;
    const origFolder = container.addFolder;
    const origTab = container.addTab;
    c.addBinding = (object, key, options) => {
      const raw = options ?? {};
      const { options: tpOptions, after } = this.transform_(raw, "binding");
      const binding = origBinding.call(
        container,
        object,
        key,
        tpOptions
      );
      this.adopt(binding, object, key, raw);
      after.forEach((fn) => fn(binding));
      return binding;
    };
    c.addFolder = (options) => {
      const raw = options ?? {};
      const { options: tpOptions, after } = this.transform_(raw, "folder");
      const folder = origFolder.call(
        container,
        tpOptions
      );
      this.wrap(folder);
      this.folders_.push([folder, raw]);
      for (const hook of this.folderHooks_) hook(folder, raw);
      after.forEach((fn) => fn(folder));
      return folder;
    };
    c.addTab = (options) => {
      const tab = origTab.call(container, options);
      this.wrapTab(tab);
      return tab;
    };
    this.disposers_.push(() => {
      delete c.addBinding;
      delete c.addFolder;
      delete c.addTab;
    });
  }
  wrapTab(tab) {
    if (this.wrapped_.has(tab)) return;
    this.wrapped_.add(tab);
    tab.pages.forEach((page) => this.wrap(page));
    const t = tab;
    const origPage = tab.addPage;
    t.addPage = (options) => {
      const page = origPage.call(tab, options);
      this.wrap(page);
      return page;
    };
    this.disposers_.push(() => delete t.addPage);
  }
  transform_(options, kind) {
    let current = options;
    const after = [];
    for (const transform of this.transforms_) {
      const result = transform(current, kind);
      current = result.options;
      if (result.after) after.push(result.after);
    }
    return { options: current, after };
  }
  /**
   * Starts tracking a binding if it is an input bound to this params object
   * on a key the kit manages. Monitors and foreign objects are left alone.
   */
  adopt(binding, object, key, options) {
    if (object !== this.params || options.readonly === true || !this.has(key)) {
      if (this.debug)
        console.info(
          `[tweakpane-plus] not tracking "${key}" (monitor or foreign object)`
        );
      return;
    }
    this.bindingKeys_.set(binding, key);
    let set = this.bindings_.get(key);
    if (!set) this.bindings_.set(key, set = /* @__PURE__ */ new Set());
    set.add(binding);
    const entry = [
      binding,
      key,
      options
    ];
    this.trackedBindings_.push(entry);
    for (const hook of this.bindingHooks_) hook(binding, key, options);
    const origDispose = binding.dispose;
    binding.dispose = () => {
      set.delete(binding);
      remove(this.trackedBindings_, entry);
      origDispose.call(binding);
    };
  }
  // ── The pipeline: programmatic changes ────────────────────────────────────
  /**
   * Applies a patch: only keys the kit manages and whose value actually
   * differs (deep comparison) count. Returns the keys that changed.
   */
  apply(patch, options) {
    this.assertLive_();
    this.closeGesture_();
    const changed = Object.keys(patch).filter(
      (key) => this.has(key) && !deepEqual(patch[key], this.params[key])
    );
    if (changed.length === 0) return changed;
    const from = /* @__PURE__ */ new Map();
    for (const key of changed) from.set(key, deepClone(this.committed_[key]));
    this.write_(changed, patch);
    this.notifyUpdate_(changed);
    const runEffects = options.effects !== false;
    if (this.txn_) {
      const txn = this.txn_;
      for (const [key, value] of from)
        if (!txn.from.has(key)) txn.from.set(key, value);
      if (runEffects) {
        this.runEffects_(changed, "change");
        for (const key of changed) txn.lastKeys.add(key);
      }
      return changed;
    }
    if (runEffects) this.runEffects_(changed, "all");
    if (options.commit !== false)
      this.emitCommit_(options.label, options.source, from);
    return changed;
  }
  /** Opens a transaction: every `apply` inside lands as one commit when it ends. */
  begin(label) {
    this.assertLive_();
    this.closeGesture_();
    if (this.txn_) {
      this.txn_.depth++;
    } else {
      this.txn_ = { label, depth: 1, from: /* @__PURE__ */ new Map(), lastKeys: /* @__PURE__ */ new Set() };
    }
    let ended = false;
    return {
      end: () => {
        if (ended) return;
        ended = true;
        this.endTransaction_();
      }
    };
  }
  endTransaction_() {
    const txn = this.txn_;
    if (!txn) return;
    if (--txn.depth > 0) return;
    this.txn_ = null;
    if (this.disposed_) return;
    this.runEffects_([...txn.lastKeys], "last");
    this.emitCommit_(txn.label, "transaction", txn.from);
  }
  /** Writes values into params (deep-cloned) and refreshes their widgets with events muted. */
  write_(keys, patch) {
    this.muted_++;
    try {
      for (const key of keys) {
        this.params[key] = deepClone(patch[key]);
        this.committed_[key] = deepClone(patch[key]);
        for (const binding of this.bindings_.get(key) ?? []) binding.refresh();
      }
    } finally {
      this.muted_--;
    }
  }
  // ── The pipeline: human edits ─────────────────────────────────────────────
  /**
   * Tweakpane's change event cannot tell a person from a refresh, so it is
   * read as "a person moved a widget" only, and ignored entirely while the
   * pipeline writes. The value is still confirmed by deep comparison, which
   * drops the phantom events colour and point bindings produce.
   */
  onChange_(ev) {
    if (this.muted_ > 0 || this.disposed_) return;
    const key = this.bindingKeys_.get(ev.target);
    if (key === void 0) return;
    const now = this.params[key];
    if (!deepEqual(now, this.committed_[key])) {
      if (!this.gesture_) {
        this.gesture_ = {
          label: ev.target.label || key,
          from: /* @__PURE__ */ new Map()
        };
      }
      if (!this.gesture_.from.has(key))
        this.gesture_.from.set(key, deepClone(this.committed_[key]));
      this.committed_[key] = deepClone(now);
      this.refreshSiblings_(key, ev.target);
      this.notifyUpdate_([key]);
      this.runEffects_([key], "change");
    }
    if (ev.last) this.closeGesture_();
  }
  /** Other widgets bound to the same key follow along. */
  refreshSiblings_(key, source) {
    const set = this.bindings_.get(key);
    if (!set || set.size < 2) return;
    this.muted_++;
    try {
      for (const binding of set) if (binding !== source) binding.refresh();
    } finally {
      this.muted_--;
    }
  }
  closeGesture_() {
    const gesture = this.gesture_;
    if (!gesture) return;
    this.gesture_ = null;
    const keys = [...gesture.from.keys()];
    this.runEffects_(keys, "last");
    this.emitCommit_(gesture.label, "edit", gesture.from);
  }
  // ── Effects and commits ───────────────────────────────────────────────────
  /**
   * Runs each unique effect of the given keys once, in declaration order,
   * skipping any effect covered by another effect in the same batch.
   * `mode` picks which effects: those on every change, those deferred to the
   * end of a gesture, or all of them (an atomic programmatic change).
   */
  runEffects_(keys, mode) {
    const order = /* @__PURE__ */ new Map();
    const covered = /* @__PURE__ */ new Set();
    for (const key of keys) {
      const s = this.settings(key);
      if (!s.effect) continue;
      const when = s.on ?? "change";
      if (mode !== "all" && when !== mode) continue;
      const rank = this.keyOrder_.get(key) ?? Number.MAX_SAFE_INTEGER;
      const prev = order.get(s.effect);
      if (prev === void 0 || rank < prev) order.set(s.effect, rank);
      for (const c of s.covers ?? []) if (c !== s.effect) covered.add(c);
    }
    const effects = [...order.entries()].filter(([effect]) => !covered.has(effect)).sort((a, b) => a[1] - b[1]).map(([effect]) => effect);
    for (const effect of effects) {
      try {
        effect(this.params, keys);
      } catch (error) {
        console.error("[tweakpane-plus] an effect threw:", error);
      }
    }
  }
  emitCommit_(label, source, from) {
    const diff = {};
    let any = false;
    for (const [key, before] of from) {
      const after = this.params[key];
      if (deepEqual(before, after)) continue;
      diff[key] = { from: deepClone(before), to: deepClone(after) };
      any = true;
    }
    if (!any) return;
    const commit = { label, source, diff };
    for (const hook of [...this.commitHooks_]) hook(commit);
  }
  notifyUpdate_(keys) {
    for (const hook of [...this.updateHooks_]) hook(keys);
  }
  assertLive_() {
    if (this.disposed_)
      throw new Error(`tweakpane-plus: pane "${this.id}" was disposed.`);
  }
  // ── Teardown ──────────────────────────────────────────────────────────────
  dispose() {
    if (this.disposed_) return;
    this.closeGesture_();
    if (this.txn_) {
      this.txn_.depth = 1;
      this.endTransaction_();
    }
    this.disposed_ = true;
    this.pane.off("change", this.onChange_);
    for (const fn of this.disposers_.splice(0).reverse()) {
      try {
        fn();
      } catch (error) {
        console.error("[tweakpane-plus] a disposer threw:", error);
      }
    }
    this.commitHooks_.length = 0;
    this.updateHooks_.length = 0;
    this.bindingHooks_.length = 0;
    this.folderHooks_.length = 0;
    if (live.get(this.id) === this) live.delete(this.id);
  }
};
function remove(list, item) {
  const i = list.indexOf(item);
  if (i >= 0) list.splice(i, 1);
}

// src/features/reset.ts
function installResetButtons(kit) {
  const releaseStyles = useStyles(kit.pane.document);
  const buttons = [];
  kit.onBinding((binding, key) => {
    const row = binding.element;
    if (!row.querySelector(".tp-lblv_v")) {
      if (kit.debug)
        console.info(
          `[tweakpane-plus] no \u21BA for "${key}": the control has no value column`
        );
      return;
    }
    const label = () => binding.label || key;
    const button = row.ownerDocument.createElement("button");
    button.type = "button";
    button.className = "tpp-reset";
    button.textContent = "\u21BA";
    button.title = "Reset to default";
    button.setAttribute("aria-label", "Reset to default");
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      resetKey(kit, key, `Reset ${label()}`);
    });
    row.classList.add("tpp-row");
    row.appendChild(button);
    buttons.push({ row, button });
  });
  kit.addDisposer(() => {
    for (const { row, button } of buttons) {
      button.remove();
      row.classList.remove("tpp-row");
    }
    releaseStyles();
  });
}
function resetKey(kit, key, label) {
  kit.apply({ [key]: kit.defaults(key) }, {
    label,
    source: "reset"
  });
}

// src/features/dynamic.ts
var BINDING_PROPS = ["hidden", "disabled", "label"];
var FOLDER_PROPS = ["hidden", "disabled", "title"];
function installDynamicProps(kit) {
  const live2 = [];
  kit.transformParams((options, kind) => {
    const props = kind === "binding" ? BINDING_PROPS : FOLDER_PROPS;
    const fns = props.filter((prop) => typeof options[prop] === "function");
    if (fns.length === 0) return { options };
    const plain = { ...options };
    const pending = [];
    for (const prop of fns) {
      const fn = options[prop];
      const value = evaluate(fn, kit.params, prop);
      plain[prop] = value;
      pending.push({ prop, fn, last: value });
    }
    return {
      options: plain,
      after(api) {
        const blade = api;
        const target = api;
        const entries = pending.map((p) => ({ ...p, api: target }));
        live2.push(...entries);
        const dispose = blade.dispose;
        blade.dispose = () => {
          for (const entry of entries) {
            const i = live2.indexOf(entry);
            if (i >= 0) live2.splice(i, 1);
          }
          dispose.call(blade);
        };
      }
    };
  });
  kit.onUpdate(() => {
    for (const entry of live2) {
      const value = evaluate(entry.fn, kit.params, entry.prop);
      if (Object.is(value, entry.last)) continue;
      entry.last = value;
      entry.api[entry.prop] = value;
    }
  });
}
function evaluate(fn, params, prop) {
  try {
    return fn(params);
  } catch (error) {
    console.error(`[tweakpane-plus] the ${prop} function threw:`, error);
    return prop === "hidden" || prop === "disabled" ? false : "";
  }
}

// src/features/undo.ts
function installUndo(kit, options = {}) {
  const limit = Math.max(1, options.limit ?? 200);
  const past = [];
  const future = [];
  kit.onCommit((commit) => {
    if (commit.source === "undo" || commit.source === "redo" || commit.source === "restore")
      return;
    const diff = {};
    let any = false;
    for (const key of Object.keys(commit.diff)) {
      if (kit.settings(key).undo === false) continue;
      diff[key] = commit.diff[key];
      any = true;
    }
    if (!any) return;
    past.push({ label: commit.label, diff });
    if (past.length > limit) past.splice(0, past.length - limit);
    future.length = 0;
  });
  function step(from, to, side, source) {
    const entry = from.pop();
    if (!entry) return false;
    const patch = {};
    for (const key of Object.keys(entry.diff)) {
      patch[key] = entry.diff[key][side];
    }
    const changed = kit.apply(patch, { label: entry.label, source });
    to.push(entry);
    if (changed.length > 0)
      kit.notify(
        `${source === "undo" ? "Undo" : "Redo"}: ${entry.label}`,
        "undo"
      );
    return true;
  }
  return {
    undo: () => step(past, future, "from", "undo"),
    redo: () => step(future, past, "to", "redo")
  };
}

// src/features/store.ts
function storageKey(id, part) {
  return `tweakpane-plus:${id}:${part}`;
}
function createStore(id, storage, notify) {
  let backend = storage;
  if (!backend) {
    try {
      backend = globalThis.localStorage;
    } catch {
      backend = void 0;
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
        "storage"
      );
    }
  };
  return {
    get enabled() {
      return enabled;
    },
    read(part) {
      try {
        const raw = backend?.getItem(storageKey(id, part));
        return raw == null ? void 0 : JSON.parse(raw);
      } catch {
        return void 0;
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
      }
    },
    disable() {
      enabled = false;
    }
  };
}
function memoryStorage() {
  const map = /* @__PURE__ */ new Map();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value))
  };
}

// src/features/actions.ts
function installActions(kit, session, store, deselectPreset) {
  let mounted = false;
  const actions = {
    get mounted() {
      return mounted;
    },
    resetAll() {
      kit.apply(kit.defaults(), { label: "Reset all", source: "reset" });
      session?.clear();
      deselectPreset();
      kit.notify("Reset all", "reset");
    },
    forgetSession() {
      session?.forget();
      store.remove("selected");
      kit.notify(
        "Session forgotten: changes won't be saved until you reload",
        "storage"
      );
    },
    mount(container) {
      mounted = true;
      const button = container.addButton({ title: "Reset all" });
      button.on("click", () => actions.resetAll());
    }
  };
  return actions;
}

// src/features/sharing.ts
function isRecipe(value) {
  if (!isPlainObject(value) || !isPlainObject(value.values)) return false;
  return Object.keys(value).every((k) => k === "values" || k === "partial");
}
function parsePresets(json) {
  if (!isPlainObject(json)) return null;
  const version = typeof json.version === "number" ? json.version : 1;
  if (isPlainObject(json.presets)) {
    const presets = {};
    for (const [name, entry] of Object.entries(json.presets)) {
      if (isRecipe(entry))
        presets[name] = {
          values: entry.values,
          partial: entry.partial === true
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
      name: typeof json.name === "string" ? json.name : void 0,
      values: json.values
    };
  }
  return { kind: "single", version, values: json };
}
function installSharing(kit, presets, options) {
  const win = kit.pane.document.defaultView;
  const recipes = Object.entries(options.recipes ?? {}).map(([name, r]) => {
    const recipe = isRecipe(r) ? r : { values: r, partial: true };
    return {
      name,
      source: "code",
      partial: recipe.partial !== false,
      values: recipe.values,
      version: options.version,
      savedAt: 0
    };
  });
  if (recipes.length) presets.addSource("code", recipes);
  let ready = Promise.resolve();
  if (options.file !== false && typeof fetch === "function") {
    let url;
    try {
      url = new URL(options.file ?? "presets.json", kit.pane.document.baseURI).href;
    } catch {
      url = void 0;
    }
    if (url && /^https?:|^file:/.test(url)) {
      ready = fetch(url).then((response) => response.ok ? response.json() : void 0).then((json) => {
        const parsed = parsePresets(json);
        if (kit.disposed || !parsed || parsed.kind !== "bundle") return;
        presets.addSource(
          "file",
          Object.entries(parsed.presets).map(([name, p]) => ({
            name,
            source: "file",
            partial: p.partial,
            values: p.values,
            version: parsed.version,
            savedAt: 0
          }))
        );
      }).catch(() => {
      });
    }
  }
  const exportBundle = ({ download = true } = {}) => {
    const bundle = {
      format: "tweakpane-plus/presets",
      version: options.version,
      presets: {}
    };
    for (const e of presets.entries()) {
      if (e.source === "code") continue;
      bundle.presets[e.name] = e.partial ? { values: e.values, partial: true } : { values: e.values };
    }
    if (download) {
      try {
        const blob = new Blob([JSON.stringify(bundle, null, 2) + "\n"], {
          type: "application/json"
        });
        const href = URL.createObjectURL(blob);
        const a = kit.pane.document.createElement("a");
        a.href = href;
        a.download = "presets.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 0);
        kit.notify(
          `Exported ${Object.keys(bundle.presets).length} presets`,
          "preset"
        );
      } catch {
        kit.notify("Couldn't export presets here", "preset");
      }
    }
    return bundle;
  };
  presets.onMount((container) => {
    const button = container.addButton({ title: "Export" });
    button.on("click", () => exportBundle());
  });
  if (options.drop !== false && win) {
    const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types ?? []].includes("Files");
    const onDragOver = (e) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e) => {
      const file = [...e.dataTransfer?.files ?? []].find(
        (f) => f.name.toLowerCase().endsWith(".json")
      );
      if (!file) return;
      e.preventDefault();
      void file.text().then((text) => {
        if (kit.disposed) return;
        let json;
        try {
          json = JSON.parse(text);
        } catch {
          kit.notify(`Couldn't read ${file.name}: not valid JSON`, "preset");
          return;
        }
        const parsed = parsePresets(json);
        if (!parsed || parsed.kind === "single" && !Object.keys(parsed.values).some((k) => kit.has(k))) {
          kit.notify(`Couldn't read ${file.name}: not a preset`, "preset");
          return;
        }
        if (parsed.kind === "bundle") {
          const values = Object.fromEntries(
            Object.entries(parsed.presets).map(([n, p]) => [n, p.values])
          );
          const count = Object.keys(values).length;
          if (presets.importSaved(values, parsed.version)) {
            kit.notify(
              `Imported ${count} preset${count === 1 ? "" : "s"} from ${file.name}`,
              "preset"
            );
          }
          return;
        }
        presets.applyValues(
          parsed.values,
          false,
          `Dropped \u201C${parsed.name ?? file.name}\u201D`,
          parsed.version,
          {
            source: "drop"
          }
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
    }
  };
}

// src/features/persist.ts
function readValues(kit, stored, options, include) {
  const values = {};
  const dropped = [];
  if (!stored || typeof stored.values !== "object" || stored.values === null)
    return { values, dropped };
  let raw = stored.values;
  const version = options.version ?? 1;
  const from = typeof stored.version === "number" ? stored.version : 1;
  if (from !== version && options.migrate) {
    try {
      raw = options.migrate({ ...raw }, from) ?? raw;
    } catch (error) {
      console.error(
        "[tweakpane-plus] migrate threw; using the stored values as they are:",
        error
      );
    }
  }
  for (const key of Object.keys(raw)) {
    if (!kit.has(key)) {
      dropped.push(key);
      continue;
    }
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
function installSession(kit, store, options, restoreWithEffects) {
  const version = options.version ?? 1;
  const delay = options.debounce ?? 300;
  const persisted = (key) => kit.settings(key).persist !== false;
  let timer;
  let dirty = false;
  let restored = false;
  const stored = store.read("session");
  if (stored) {
    const { values } = readValues(kit, stored, options, persisted);
    if (Object.keys(values).length > 0) {
      kit.apply(values, {
        label: "Restore",
        source: "restore",
        commit: false,
        effects: restoreWithEffects
      });
    }
    restored = true;
  }
  const save = () => {
    clearTimeout(timer);
    timer = void 0;
    if (!dirty) return;
    dirty = false;
    let values = kit.snapshot(persisted);
    if (options.beforeSave) values = options.beforeSave(values);
    store.write("session", { version, values });
  };
  const schedule = () => {
    if (!store.enabled) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(save, delay);
  };
  kit.onCommit((commit) => {
    if (commit.source === "restore") return;
    if (Object.keys(commit.diff).some(persisted)) schedule();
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
      store.remove("session");
    },
    forget() {
      clearTimeout(timer);
      dirty = false;
      store.remove("session");
      store.disable();
    }
  };
}

// src/features/presets.ts
var NONE = "";
function installPresets(kit, store, storage) {
  const version = storage.version ?? 1;
  const inPresets = (key) => kit.settings(key).presets !== false;
  const saved = /* @__PURE__ */ new Map();
  const builtIn = {
    code: [],
    file: []
  };
  const stored = store.read("presets");
  if (stored && typeof stored.presets === "object" && stored.presets) {
    for (const [name, p] of Object.entries(stored.presets)) {
      if (!p || typeof p.values !== "object") continue;
      saved.set(name, {
        name,
        source: "saved",
        partial: false,
        values: p.values,
        version: stored.version,
        savedAt: p.savedAt ?? 0
      });
    }
  }
  let selected = store.read(
    "selected"
  )?.name;
  const views = [];
  const mountHooks = [];
  let mounted = false;
  function entries() {
    const byName = /* @__PURE__ */ new Map();
    for (const e of builtIn.code) byName.set(e.name, e);
    for (const e of builtIn.file) byName.set(e.name, e);
    for (const e of [...saved.values()].sort((a, b) => a.savedAt - b.savedAt)) {
      byName.delete(e.name);
      byName.set(e.name, e);
    }
    return [...byName.values()];
  }
  const find = (name) => entries().find((e) => e.name === name);
  function persistLibrary() {
    const presets = {};
    for (const e of saved.values())
      presets[e.name] = { values: e.values, savedAt: e.savedAt };
    return store.write(
      "presets",
      { version, presets },
      { explicit: true }
    );
  }
  function setSelected(name) {
    selected = name;
    if (name === void 0) store.remove("selected");
    else store.write("selected", { name });
    refresh();
  }
  function refresh() {
    for (const update of views) update();
  }
  function applyValues(values, partial, label, from, how = {}) {
    const { values: fitted, dropped } = readValues(
      kit,
      { version: from ?? version, values },
      storage,
      inPresets
    );
    let patch = fitted;
    if (!partial) {
      patch = {};
      for (const key of kit.keys)
        if (inPresets(key)) patch[key] = kit.defaults(key);
      Object.assign(patch, fitted);
    }
    kit.apply(patch, {
      label,
      source: how.source ?? "preset",
      commit: how.commit,
      effects: how.effects
    });
    if (dropped.length > 0) {
      kit.notify(
        `${label}: skipped ${dropped.join(", ")} (no longer in this tool)`,
        "preset"
      );
    } else if (!how.quiet) {
      kit.notify(label, "preset");
    }
  }
  const api = {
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
        ...[...saved.values()].map((e) => e.savedAt + 1)
      );
      const before = new Map(saved);
      for (const [name, values] of Object.entries(presets)) {
        saved.set(name, {
          name,
          source: "saved",
          partial: false,
          values: deepClone(values),
          version: from,
          savedAt: at++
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
      const values = kit.snapshot(inPresets);
      const previous = saved.get(trimmed);
      saved.set(trimmed, {
        name: trimmed,
        source: "saved",
        partial: false,
        values: deepClone(values),
        version,
        savedAt: Math.max(
          Date.now(),
          ...[...saved.values()].map((e) => e.savedAt + 1)
        )
      });
      if (!persistLibrary()) {
        if (previous) saved.set(trimmed, previous);
        else saved.delete(trimmed);
        return false;
      }
      setSelected(trimmed);
      kit.notify(
        previous ? `Updated preset \u201C${trimmed}\u201D` : `Saved preset \u201C${trimmed}\u201D`,
        "preset"
      );
      return true;
    },
    apply(name) {
      const entry = find(name);
      if (!entry) {
        kit.notify(`No preset \u201C${name}\u201D`, "preset");
        return false;
      }
      setSelected(name);
      applyValues(
        deepClone(entry.values),
        entry.partial,
        `Preset \u201C${name}\u201D`,
        entry.version
      );
      return true;
    },
    remove(name) {
      const entry = saved.get(name);
      if (!entry) {
        if (find(name))
          kit.notify(`\u201C${name}\u201D is built in and can't be removed`, "preset");
        return false;
      }
      saved.delete(name);
      if (!persistLibrary()) {
        saved.set(name, entry);
        return false;
      }
      if (selected === name && !find(name)) setSelected(void 0);
      else refresh();
      kit.notify(`Removed preset \u201C${name}\u201D`, "preset");
      return true;
    },
    list() {
      return entries().map(({ name, source, partial }) => ({
        name,
        source,
        partial
      }));
    },
    mount(container) {
      mounted = true;
      const state = { name: selected ?? "" };
      let muted = false;
      const nameField = container.addBlade({
        view: "text",
        label: "name",
        parse: (v) => String(v),
        value: state.name
      });
      nameField.on("change", (ev) => state.name = ev.value);
      const list = container.addBlade({
        view: "list",
        label: "preset",
        options: [{ text: "\u2014", value: NONE }],
        value: NONE
      });
      list.on("change", (ev) => {
        if (muted) return;
        if (ev.value === NONE) {
          setSelected(void 0);
          return;
        }
        state.name = ev.value;
        muted = true;
        nameField.value = ev.value;
        muted = false;
        api.apply(ev.value);
      });
      const save = container.addButton({ title: "Save" });
      save.on("click", () => api.save(state.name || selected || ""));
      const update = container.addButton({ title: "Update" });
      update.on("click", () => {
        if (!selected) kit.notify("Select a preset to update", "preset");
        else api.save(selected);
      });
      const remove2 = container.addButton({ title: "Remove" });
      remove2.on("click", () => {
        if (selected) api.remove(selected);
      });
      const render = () => {
        const all = entries();
        muted = true;
        list.options = [
          { text: "\u2014", value: NONE },
          ...all.map((e) => ({
            text: e.source === "saved" ? e.name : `${e.name} (built in)`,
            value: e.name
          }))
        ];
        list.value = selected && all.some((e) => e.name === selected) ? selected : NONE;
        muted = false;
        const isSaved = !!selected && saved.has(selected);
        update.disabled = !selected;
        remove2.disabled = !isSaved;
      };
      views.push(render);
      for (const hook of mountHooks) hook(container);
      render();
    }
  };
  return api;
}

// src/create.ts
function createPane(config) {
  const pane = new Pane({
    container: config.container,
    title: config.title,
    expanded: config.expanded
  });
  for (const plugin of config.plugins ?? []) pane.registerPlugin(plugin);
  let kit;
  try {
    kit = new Kit({
      id: config.id,
      pane,
      params: config.params,
      defaults: config.defaults,
      keys: config.keys,
      debug: config.debug,
      replace: config.replaceExisting
    });
  } catch (error) {
    pane.dispose();
    throw error;
  }
  kit.wrap(pane);
  kit.addDisposer(() => pane.dispose());
  return finish(kit, config, false);
}
function attach(pane, params, options) {
  const kit = new Kit({
    id: options.id,
    pane,
    params,
    defaults: options.defaults,
    keys: options.keys,
    debug: options.debug,
    replace: options.replaceExisting
  });
  const found = walk(pane);
  found.containers.forEach((c) => kit.wrap(c));
  found.tabs.forEach((t) => kit.wrapTab(t));
  for (const b of found.bindings) {
    kit.adopt(
      b.binding,
      b.object,
      b.key,
      b.readonly ? { readonly: true } : { label: b.binding.label ?? void 0 }
    );
  }
  return finish(kit, options, true);
}
var kits = /* @__PURE__ */ new WeakMap();
function kitOf(ui) {
  const kit = kits.get(ui);
  if (!kit) throw new Error("tweakpane-plus: not a ui handle");
  return kit;
}
function finish(kit, options, existing) {
  try {
    return install(kit, options, existing);
  } catch (error) {
    kit.dispose();
    throw error;
  }
}
function install(kit, options, existing) {
  if (options.toast !== false) {
    const toast = createToast(() => kit.pane.element, options.toast);
    kit.notify = toast.show;
    kit.addDisposer(toast.dispose);
  }
  const storage = options.storage === false ? null : options.storage ?? {};
  const store = createStore(
    kit.id,
    storage ? storage.storage : memoryStorage(),
    (m, c) => kit.notify(m, c)
  );
  const session = storage && options.session !== false ? installSession(kit, store, storage, existing) : null;
  installDynamicProps(kit);
  if (options.mobile !== false)
    installMobileCollapse(kit, options.mobile ?? SMALL_SCREEN);
  if (options.resetButtons !== false) installResetButtons(kit);
  const history = options.undo === false ? null : installUndo(kit, options.undo);
  if (options.keyboard !== false)
    installKeyboard(kit, history, options.keyboard ?? {});
  const presets = installPresets(kit, store, storage ?? {});
  const actions = installActions(
    kit,
    session,
    store,
    () => presets.setSelected(void 0)
  );
  if (!session?.restored && presets.selected !== void 0)
    presets.setSelected(void 0);
  const sharing = installSharing(kit, presets, {
    recipes: options.presets,
    file: options.presetsFile,
    drop: options.drop,
    version: storage?.version ?? 1
  });
  const ui = makeUi(kit, { history, presets, actions, sharing });
  kits.set(ui, kit);
  if (options.appendPanels !== false) appendPanels(kit, presets, actions);
  options.hot?.dispose(() => ui.dispose());
  return Object.assign(ui, { ui });
}
function appendPanels(kit, presets, actions) {
  queueMicrotask(() => {
    if (kit.disposed) return;
    const pane = kit.pane;
    const add = (title) => {
      const folder = pane.addFolder({ title, expanded: false });
      kit.addDisposer(() => folder.dispose());
      return folder;
    };
    if (!presets.mounted) {
      const folder = add("Presets");
      presets.mount(folder);
      if (!actions.mounted) {
        folder.addBlade({ view: "separator" });
        actions.mount(folder);
      }
    } else if (!actions.mounted) {
      actions.mount(add("Actions"));
    }
  });
}
function defaultLabel(keys) {
  return keys.length === 1 ? keys[0] : "Change";
}
function alreadyPlaced(method) {
  console.warn(
    `[tweakpane-plus] ui.${method}: these controls are already in the pane. Call it during setup, before the kit appends them on its own.`
  );
}
function makeUi(kit, { history, presets, actions, sharing }) {
  function transaction(label, fn) {
    const handle = kit.begin(label);
    if (!fn) return handle;
    let result;
    try {
      result = fn();
    } catch (error) {
      handle.end();
      throw error;
    }
    if (result instanceof Promise) {
      return result.finally(() => handle.end());
    }
    handle.end();
    return result;
  }
  return {
    pane: kit.pane,
    params: kit.params,
    set(patch, options) {
      kit.apply(patch, {
        label: options?.label ?? defaultLabel(Object.keys(patch)),
        source: "set"
      });
    },
    transaction,
    bind(container, key, options, settings) {
      if (settings) kit.declare(key, settings);
      return container.addBinding(
        kit.params,
        key,
        options
      );
    },
    undo: () => history?.undo() ?? false,
    redo: () => history?.redo() ?? false,
    reset(key) {
      if (key === void 0) actions.resetAll();
      else resetKey(kit, key, `Reset ${key}`);
    },
    forgetSession() {
      actions.forgetSession();
    },
    addActions(container) {
      if (actions.mounted) return alreadyPlaced("addActions");
      actions.mount(container);
    },
    presets: {
      save: (name) => presets.save(name),
      apply: (name) => presets.apply(name),
      remove: (name) => presets.remove(name),
      list: () => presets.list(),
      export: (options) => sharing.export(options),
      ready: () => sharing.ready,
      get selected() {
        return presets.selected;
      }
    },
    addPresets(container) {
      if (presets.mounted) return alreadyPlaced("addPresets");
      presets.mount(container);
    },
    notify(message, category) {
      kit.notify(message, category);
    },
    dispose() {
      kit.dispose();
    }
  };
}

export {
  deepClone,
  isTyping,
  createPane,
  attach,
  kitOf
};
//# sourceMappingURL=chunk-SCRX3NTT.js.map