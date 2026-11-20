import type {
  BindingApi,
  FolderApi,
  TabApi,
  TabPageApi,
  TpChangeEvent,
} from "@tweakpane/core";
import type { Pane } from "tweakpane";
import { deepClone, deepEqual } from "./clone.js";
import type {
  ChangeSource,
  Commit,
  Diff,
  Effect,
  KeySettings,
  KeysConfig,
  ParamKey,
  Params,
  ToastCategory,
} from "./types.js";

/** Options for one programmatic application of values. */
export interface ApplyOptions {
  label: string;
  source: ChangeSource;
  /** `false` applies without emitting a commit (no undo entry, no save). */
  commit?: boolean;
  /** `false` applies without running effects (boot restore, before the sketch exists). */
  effects?: boolean;
}

/** Called with every binding the kit tracks: the row-decorator seam. */
export type BindingHook<P> = (
  binding: BindingApi,
  key: ParamKey<P>,
  options: Record<string, unknown>,
) => void;
/** Called with every folder added through a wrapped container. */
export type FolderHook = (
  folder: FolderApi,
  options: Record<string, unknown>,
) => void;
/** Called after every applied change, mid-gesture included, with the keys that moved. */
export type UpdateHook<P> = (keys: ParamKey<P>[]) => void;
/** Called once per finished change: the commit-listener seam. */
export type CommitHook<P> = (commit: Commit<P>) => void;
/** Lets a feature rewrite the params Tweakpane sees for a new binding or folder. */
export type ParamsTransform = (
  options: Record<string, unknown>,
  kind: "binding" | "folder",
) => {
  options: Record<string, unknown>;
  after?: (api: BindingApi | FolderApi) => void;
};

interface Gesture<P> {
  label: string;
  from: Map<ParamKey<P>, unknown>;
}

interface Transaction<P> {
  label: string;
  depth: number;
  from: Map<ParamKey<P>, unknown>;
  lastKeys: Set<ParamKey<P>>;
}

/** An open transaction, for gestures that span several events (a canvas drag). */
export interface TransactionHandle {
  /** Closes the transaction: deferred effects run, and one undo entry lands. */
  end(): void;
}

const live = new Map<string, { dispose(): void }>();

type AnyContainer = Pane | FolderApi | TabPageApi;

/**
 * The kit: one params object, one id, one edit pipeline.
 *
 * Every path that changes a value goes through `apply` (programmatic) or the
 * human-edit listener (a person moved a widget). Both compute the changed keys
 * by deep comparison, refresh widgets with the change listener muted, run each
 * unique effect once, and finish with one commit that features listen to.
 */
export class Kit<P extends Params> {
  readonly id: string;
  readonly pane: Pane;
  readonly params: P;
  readonly debug: boolean;

  private readonly defaults_: P;
  /** The last value the pipeline accepted for each key; human edits are confirmed against it. */
  private readonly committed_: P;
  private readonly settings_ = new Map<ParamKey<P>, KeySettings<P>>();
  private readonly keyOrder_ = new Map<ParamKey<P>, number>();
  private readonly bindingKeys_ = new WeakMap<object, ParamKey<P>>();
  private readonly bindings_ = new Map<ParamKey<P>, Set<BindingApi>>();
  private readonly trackedBindings_: Array<
    [BindingApi, ParamKey<P>, Record<string, unknown>]
  > = [];
  private readonly folders_: Array<[FolderApi, Record<string, unknown>]> = [];
  private readonly wrapped_ = new WeakSet<object>();

  private readonly bindingHooks_: BindingHook<P>[] = [];
  private readonly folderHooks_: FolderHook[] = [];
  private readonly updateHooks_: UpdateHook<P>[] = [];
  private readonly commitHooks_: CommitHook<P>[] = [];
  private readonly transforms_: ParamsTransform[] = [];
  private readonly disposers_: Array<() => void> = [];

  private muted_ = 0;
  private gesture_: Gesture<P> | null = null;
  private txn_: Transaction<P> | null = null;
  private disposed_ = false;

  /** Replaced by the toast feature; until then messages go to the console in debug mode. */
  notify: (message: string, category?: ToastCategory) => void = (message) => {
    if (this.debug) console.info(`[tweakpane-plus] ${message}`);
  };

  constructor(config: {
    id: string;
    pane: Pane;
    params: P;
    defaults?: P;
    keys?: KeysConfig<P>;
    debug?: boolean;
    /** Dispose a live pane with the same id instead of throwing (hot reload). */
    replace?: boolean;
  }) {
    if (!config.id)
      throw new Error(
        "tweakpane-plus: `id` is required (it namespaces stored state).",
      );
    const existing = live.get(config.id);
    if (existing && config.replace) {
      console.warn(
        `[tweakpane-plus] replacing the live pane "${config.id}" (left behind by a hot reload?)`,
      );
      existing.dispose();
    } else if (existing) {
      throw new Error(
        `tweakpane-plus: a pane with id "${config.id}" already exists. Each tool needs its own id, or dispose the old one first.`,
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
      for (const key of Object.keys(config.keys) as ParamKey<P>[]) {
        this.declare(key, config.keys[key]!);
      }
    }
    this.onChange_ = this.onChange_.bind(this);
    this.pane.on("change", this.onChange_);
  }

  // ── Params, defaults, settings ────────────────────────────────────────────

  /** The param keys the kit manages: those present in the defaults. */
  get keys(): ParamKey<P>[] {
    return Object.keys(this.defaults_) as ParamKey<P>[];
  }

  has(key: string): key is ParamKey<P> {
    return Object.prototype.hasOwnProperty.call(this.defaults_, key);
  }

  /** A private deep clone of one default, or of all of them. Never a reference. */
  defaults(): P;
  defaults<K extends ParamKey<P>>(key: K): P[K];
  defaults(key?: ParamKey<P>): unknown {
    return deepClone(key === undefined ? this.defaults_ : this.defaults_[key]);
  }

  /** A deep clone of the current values. */
  snapshot(filter?: (key: ParamKey<P>) => boolean): Partial<P> {
    const out: Partial<P> = {};
    for (const key of this.keys) {
      if (!filter || filter(key)) out[key] = deepClone(this.params[key]);
    }
    return out;
  }

  settings(key: ParamKey<P>): KeySettings<P> {
    return this.settings_.get(key) ?? {};
  }

  /** Merges settings for a key over what was declared before. */
  declare(key: ParamKey<P>, settings: KeySettings<P>): void {
    this.settings_.set(key, { ...this.settings_.get(key), ...settings });
    if (!this.keyOrder_.has(key)) this.keyOrder_.set(key, this.keyOrder_.size);
  }

  // ── Seams for features ────────────────────────────────────────────────────

  /** Row-decorator seam. Replays bindings already tracked. */
  onBinding(hook: BindingHook<P>): void {
    this.bindingHooks_.push(hook);
    for (const [b, k, o] of this.trackedBindings_) hook(b, k, o);
  }

  /** Folder seam. Replays folders already added through the kit. */
  onFolder(hook: FolderHook): void {
    this.folderHooks_.push(hook);
    for (const [f, o] of this.folders_) hook(f, o);
  }

  onUpdate(hook: UpdateHook<P>): () => void {
    this.updateHooks_.push(hook);
    return () => remove(this.updateHooks_, hook);
  }

  /** Commit-listener seam: one call per finished change, whatever its source. */
  onCommit(hook: CommitHook<P>): () => void {
    this.commitHooks_.push(hook);
    return () => remove(this.commitHooks_, hook);
  }

  /** Lets a feature consume kit-only options before Tweakpane sees them. */
  transformParams(transform: ParamsTransform): void {
    this.transforms_.push(transform);
  }

  addDisposer(fn: () => void): void {
    this.disposers_.push(fn);
  }

  get disposed(): boolean {
    return this.disposed_;
  }

  /** True while the pipeline is writing values itself. */
  get applying(): boolean {
    return this.muted_ > 0;
  }

  // ── Interception ──────────────────────────────────────────────────────────

  /**
   * Wraps `addBinding` / `addFolder` / `addTab` on this one container instance,
   * and every container it hands back. Tweakpane's classes are not modified:
   * the wrappers are own properties, removed again on dispose.
   */
  wrap(container: AnyContainer): void {
    if (this.wrapped_.has(container)) return;
    this.wrapped_.add(container);
    // Own properties shadow the prototype methods; deleting them restores Tweakpane's.
    const c = container as unknown as Record<string, unknown>;
    const origBinding = container.addBinding;
    const origFolder = container.addFolder;
    const origTab = container.addTab;

    c.addBinding = (
      object: object,
      key: string,
      options?: Record<string, unknown>,
    ) => {
      const raw = options ?? {};
      const { options: tpOptions, after } = this.transform_(raw, "binding");
      const binding = origBinding.call(
        container,
        object as never,
        key as never,
        tpOptions as never,
      ) as BindingApi;
      this.adopt(binding, object, key, raw);
      after.forEach((fn) => fn(binding));
      return binding;
    };
    c.addFolder = (options: Record<string, unknown>) => {
      const raw = options ?? {};
      const { options: tpOptions, after } = this.transform_(raw, "folder");
      const folder = origFolder.call(
        container,
        tpOptions as never,
      ) as FolderApi;
      this.wrap(folder);
      this.folders_.push([folder, raw]);
      for (const hook of this.folderHooks_) hook(folder, raw);
      after.forEach((fn) => fn(folder));
      return folder;
    };
    c.addTab = (options: never) => {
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

  wrapTab(tab: TabApi): void {
    if (this.wrapped_.has(tab)) return;
    this.wrapped_.add(tab);
    tab.pages.forEach((page) => this.wrap(page));
    const t = tab as unknown as Record<string, unknown>;
    const origPage = tab.addPage;
    t.addPage = (options: never) => {
      const page = origPage.call(tab, options);
      this.wrap(page);
      return page;
    };
    this.disposers_.push(() => delete t.addPage);
  }

  private transform_(
    options: Record<string, unknown>,
    kind: "binding" | "folder",
  ) {
    let current = options;
    const after: Array<(api: BindingApi | FolderApi) => void> = [];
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
  adopt(
    binding: BindingApi,
    object: unknown,
    key: string,
    options: Record<string, unknown>,
  ): void {
    if (object !== this.params || options.readonly === true || !this.has(key)) {
      if (this.debug)
        console.info(
          `[tweakpane-plus] not tracking "${key}" (monitor or foreign object)`,
        );
      return;
    }
    this.bindingKeys_.set(binding, key);
    let set = this.bindings_.get(key);
    if (!set) this.bindings_.set(key, (set = new Set()));
    set.add(binding);
    const entry: [BindingApi, ParamKey<P>, Record<string, unknown>] = [
      binding,
      key,
      options,
    ];
    this.trackedBindings_.push(entry);
    for (const hook of this.bindingHooks_) hook(binding, key, options);
    // A binding disposed by the host must not be refreshed again.
    const origDispose = binding.dispose;
    (binding as unknown as Record<string, unknown>).dispose = () => {
      set!.delete(binding);
      remove(this.trackedBindings_, entry);
      origDispose.call(binding);
    };
  }

  /** Every tracked binding, for features that decorate after the fact. */
  bindings(key?: ParamKey<P>): BindingApi[] {
    if (key !== undefined) return [...(this.bindings_.get(key) ?? [])];
    return this.trackedBindings_.map(([b]) => b);
  }

  // ── The pipeline: programmatic changes ────────────────────────────────────

  /**
   * Applies a patch: only keys the kit manages and whose value actually
   * differs (deep comparison) count. Returns the keys that changed.
   */
  apply(patch: Partial<P>, options: ApplyOptions): ParamKey<P>[] {
    this.assertLive_();
    this.closeGesture_();
    const changed = (Object.keys(patch) as ParamKey<P>[]).filter(
      (key) => this.has(key) && !deepEqual(patch[key], this.params[key]),
    );
    if (changed.length === 0) return changed;

    const from = new Map<ParamKey<P>, unknown>();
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
  begin(label: string): TransactionHandle {
    this.assertLive_();
    this.closeGesture_();
    if (this.txn_) {
      this.txn_.depth++;
    } else {
      this.txn_ = { label, depth: 1, from: new Map(), lastKeys: new Set() };
    }
    let ended = false;
    return {
      end: () => {
        if (ended) return;
        ended = true;
        this.endTransaction_();
      },
    };
  }

  private endTransaction_(): void {
    const txn = this.txn_;
    if (!txn) return;
    if (--txn.depth > 0) return;
    this.txn_ = null;
    if (this.disposed_) return;
    this.runEffects_([...txn.lastKeys], "last");
    this.emitCommit_(txn.label, "transaction", txn.from);
  }

  /** Writes values into params (deep-cloned) and refreshes their widgets with events muted. */
  private write_(keys: ParamKey<P>[], patch: Partial<P>): void {
    this.muted_++;
    try {
      for (const key of keys) {
        this.params[key] = deepClone(patch[key]) as P[ParamKey<P>];
        this.committed_[key] = deepClone(patch[key]) as P[ParamKey<P>];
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
  private onChange_(ev: TpChangeEvent<unknown>): void {
    if (this.muted_ > 0 || this.disposed_) return;
    const key = this.bindingKeys_.get(ev.target as object);
    if (key === undefined) return;
    const now = this.params[key];
    if (!deepEqual(now, this.committed_[key])) {
      if (!this.gesture_) {
        this.gesture_ = {
          label: (ev.target as BindingApi).label || key,
          from: new Map(),
        };
      }
      if (!this.gesture_.from.has(key))
        this.gesture_.from.set(key, deepClone(this.committed_[key]));
      this.committed_[key] = deepClone(now);
      this.refreshSiblings_(key, ev.target as BindingApi);
      this.notifyUpdate_([key]);
      this.runEffects_([key], "change");
    }
    if (ev.last) this.closeGesture_();
  }

  /** Other widgets bound to the same key follow along. */
  private refreshSiblings_(key: ParamKey<P>, source: BindingApi): void {
    const set = this.bindings_.get(key);
    if (!set || set.size < 2) return;
    this.muted_++;
    try {
      for (const binding of set) if (binding !== source) binding.refresh();
    } finally {
      this.muted_--;
    }
  }

  private closeGesture_(): void {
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
  private runEffects_(
    keys: ParamKey<P>[],
    mode: "change" | "last" | "all",
  ): void {
    const order = new Map<Effect<P>, number>();
    const covered = new Set<Effect<P>>();
    for (const key of keys) {
      const s = this.settings(key);
      if (!s.effect) continue;
      const when = s.on ?? "change";
      if (mode !== "all" && when !== mode) continue;
      const rank = this.keyOrder_.get(key) ?? Number.MAX_SAFE_INTEGER;
      const prev = order.get(s.effect);
      if (prev === undefined || rank < prev) order.set(s.effect, rank);
      for (const c of s.covers ?? []) if (c !== s.effect) covered.add(c);
    }
    const effects = [...order.entries()]
      .filter(([effect]) => !covered.has(effect))
      .sort((a, b) => a[1] - b[1])
      .map(([effect]) => effect);
    for (const effect of effects) {
      try {
        effect(this.params, keys);
      } catch (error) {
        console.error("[tweakpane-plus] an effect threw:", error);
      }
    }
  }

  private emitCommit_(
    label: string,
    source: ChangeSource,
    from: Map<ParamKey<P>, unknown>,
  ): void {
    const diff: Diff<P> = {};
    let any = false;
    for (const [key, before] of from) {
      const after = this.params[key];
      if (deepEqual(before, after)) continue;
      diff[key] = { from: deepClone(before), to: deepClone(after) };
      any = true;
    }
    if (!any) return;
    const commit: Commit<P> = { label, source, diff };
    for (const hook of [...this.commitHooks_]) hook(commit);
  }

  private notifyUpdate_(keys: ParamKey<P>[]): void {
    for (const hook of [...this.updateHooks_]) hook(keys);
  }

  /** Re-runs update hooks for every key (dynamic props after the builder ran). */
  touchAll(): void {
    this.notifyUpdate_(this.keys);
  }

  private assertLive_(): void {
    if (this.disposed_)
      throw new Error(`tweakpane-plus: pane "${this.id}" was disposed.`);
  }

  // ── Teardown ──────────────────────────────────────────────────────────────

  dispose(): void {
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
}

function remove<T>(list: T[], item: T): void {
  const i = list.indexOf(item);
  if (i >= 0) list.splice(i, 1);
}
