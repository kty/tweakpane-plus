import { Pane } from "tweakpane";
import type { TpPluginBundle } from "@tweakpane/core";
import { Kit, type TransactionHandle } from "./core/kit.js";
import { walk } from "./core/walk.js";
import { createToast, type ToastOptions } from "./features/toast.js";
import { installResetButtons, resetKey } from "./features/reset.js";
import { installDynamicProps } from "./features/dynamic.js";
import {
  installUndo,
  type UndoHistory,
  type UndoOptions,
} from "./features/undo.js";
import { matches, onShortcut, type Shortcut } from "./features/keyboard.js";
import { createStore, memoryStorage } from "./features/store.js";
import { installActions, type Actions } from "./features/actions.js";
import {
  installSharing,
  type PresetBundle,
  type PresetRecipes,
  type Sharing,
} from "./features/sharing.js";
import {
  installPresets,
  type PresetsApi,
  type PresetsInternal,
} from "./features/presets.js";
import {
  installSession,
  type Session,
  type StorageOptions,
} from "./features/persist.js";
import {
  installMobileCollapse,
  SMALL_SCREEN,
  togglePanel,
} from "./features/panel.js";
import type { PlusBindingParams, PlusPane } from "./core/plus-types.js";
import type {
  BindingApi,
  Container,
  KeySettings,
  KeysConfig,
  ParamKey,
  Params,
  ToastCategory,
} from "./core/types.js";

/** Options shared by `createPane` and `attach`. */
export interface KitOptions<P extends Params> {
  /** Required. Namespaces stored state; two live panes with one id throw. */
  id: string;
  /** Per-param settings, read like a schema for the params object. */
  keys?: KeysConfig<P>;
  /** What ↺ and Reset all return to. Defaults to a deep clone of `params` at creation. */
  defaults?: P;
  /** Logs controls the kit skipped, and other diagnostics. */
  debug?: boolean;
  /**
   * Disposes a live pane with the same id instead of throwing. The React
   * adapter turns this on so a hot reload cannot leave a second pane behind.
   */
  replaceExisting?: boolean;
  /** Pass `import.meta.hot` so a hot update disposes this pane before the module re-runs. */
  hot?: { dispose(callback: () => void): void } | undefined;
  /** Toast settings, or `false` for none (messages then go to the console in debug mode). */
  toast?: false | ToastOptions;
  /** `false` leaves rows without a ↺ button. */
  resetButtons?: boolean;
  /**
   * `false` stops the kit appending the Presets folder (and Reset all) on its
   * own; place them with `ui.addPresets` / `ui.addActions`, or not at all.
   */
  appendPanels?: boolean;
  /**
   * Code recipes, read-only: `{ calm: { speed: 2 } }` applies as a patch;
   * `{ base: { values: {...}, partial: false } }` replaces everything.
   */
  presets?: PresetRecipes<P>;
  /** Relative URL of the read-only seed bundle, or `false`. Default `"presets.json"`. */
  presetsFile?: string | false;
  /** `false` ignores `.json` files dropped on the window. */
  drop?: boolean;
  /** Undo history settings, or `false` for none. */
  undo?: false | UndoOptions;
  /** Shortcut settings, or `false` to register none. */
  keyboard?: false | KeyboardOptions;
  /** `false` stores presets but not the session (values start from the defaults on reload). */
  session?: boolean;
  /** Session and preset storage settings, or `false` to keep nothing across reloads. */
  storage?: false | StorageOptions;
  /**
   * Media query under which every folder starts collapsed. Default
   * `"(max-width: 640px)"`; `false` leaves folders as authored.
   */
  mobile?: false | string;
}

/** The kit registers these shortcuts only. Each takes a combo, a list of combos, or `false`. */
export interface KeyboardOptions {
  /** Default `"mod+z"` (⌘Z / Ctrl+Z). */
  undo?: Shortcut;
  /** Default `["mod+shift+z", "mod+y"]`. */
  redo?: Shortcut;
  /** Toggles the panel. Default `"h"`. */
  hide?: Shortcut;
  /**
   * `"pane"` (default) toggles Tweakpane's own hidden state; `"class"` toggles
   * `hideClass` on the host container instead, so CSS can animate the panel away.
   */
  hideMode?: "pane" | "class";
  /** The class `hideMode: "class"` toggles. Default `"tpp-hidden"`. */
  hideClass?: string;
}

export interface CreatePaneConfig<P extends Params> extends KitOptions<P> {
  /** The params object. It stays the live object: the kit writes into it. */
  params: P;
  container?: HTMLElement;
  title?: string;
  expanded?: boolean;
  /** Third-party Tweakpane plugins, registered before anything binds. */
  plugins?: TpPluginBundle[];
}

export interface AttachOptions<P extends Params> extends KitOptions<P> {}

/** The `ui` handle. Every method is a plain closure, safe to destructure. */
export interface Ui<P extends Params> {
  /**
   * The Tweakpane instance; `addBinding` / `addFolder` / `addTab` are tracked
   * automatically and accept `hidden` / `disabled` / `label` / `title` as
   * functions of the params.
   */
  pane: PlusPane<P>;
  /** The live params object. */
  params: P;
  /**
   * Changes params from outside the pane: runs effects, updates the widgets,
   * records one undo entry and saves.
   */
  set(patch: Partial<P>, options?: { label?: string }): void;
  /**
   * Everything inside becomes one undo entry; widgets update live throughout.
   * A function returning a promise keeps the transaction open until it settles.
   * Without a function, returns a handle to `end()` later (a canvas drag).
   */
  transaction<T>(label: string, fn: () => T): T;
  transaction(label: string): TransactionHandle;
  /** Binds a param with settings declared at the control; they merge over `keys`. */
  bind<K extends ParamKey<P>>(
    container: Container,
    key: K,
    options?: PlusBindingParams<P>,
    settings?: KeySettings<P>,
  ): BindingApi;
  /** Undoes the last change; returns `false` when there is nothing to undo. */
  undo(): boolean;
  /** Redoes the last undone change; returns `false` when there is nothing to redo. */
  redo(): boolean;
  /** Returns one param, or with no key every param (Reset all), to its code default: one undo entry. */
  reset(key?: ParamKey<P>): void;
  /** Clears the stored session and stops saving until reload, with a toast saying so. */
  forgetSession(): void;
  /**
   * Places the Reset all button in a container of your choice. Without this
   * call it is appended to the pane, collapsed, with the Presets folder.
   */
  addActions(container: Container): void;
  /** The preset library. */
  presets: PresetsApi & {
    /** The library as a bundle (seed-file and saved presets); downloads `presets.json` unless `download: false`. */
    export(options?: { download?: boolean }): PresetBundle;
    /** Settles once the seed `presets.json` has loaded or failed. */
    ready(): Promise<void>;
  };
  /**
   * Places the Presets controls in a container of your choice. Without this
   * call they are appended to the pane in a collapsed folder.
   */
  addPresets(container: Container): void;
  /** Shows a toast (or logs, with the toast switched off). */
  notify(message: string, category?: ToastCategory): void;
  /** Removes every listener and element the kit added; disposes the pane if the kit created it. */
  dispose(): void;
}

/** What `createPane` and `attach` return: the `ui` handle, with `pane`, `params` and `ui` alongside. */
export type PaneKit<P extends Params> = Ui<P> & { ui: Ui<P> };

/**
 * Creates a Tweakpane instance with every feature on.
 *
 * Only this path can capture defaults and restore the saved session before any
 * control exists, so there is no ordering rule for the author to get right.
 */
export function createPane<P extends Params>(
  config: CreatePaneConfig<P>,
): PaneKit<P> {
  const pane = new Pane({
    container: config.container,
    title: config.title,
    expanded: config.expanded,
  });
  for (const plugin of config.plugins ?? []) pane.registerPlugin(plugin);
  let kit: Kit<P>;
  try {
    kit = new Kit({
      id: config.id,
      pane,
      params: config.params,
      defaults: config.defaults,
      keys: config.keys,
      debug: config.debug,
      replace: config.replaceExisting,
    });
  } catch (error) {
    pane.dispose();
    throw error;
  }
  kit.wrap(pane);
  kit.addDisposer(() => pane.dispose());
  return finish(kit, config, false);
}

/**
 * Enhances a pane created elsewhere. Controls already on it are tracked when
 * they bind to `params`; defaults are captured now, from `params` as it is.
 */
export function attach<P extends Params>(
  pane: Pane,
  params: P,
  options: AttachOptions<P>,
): PaneKit<P> {
  const kit = new Kit({
    id: options.id,
    pane,
    params,
    defaults: options.defaults,
    keys: options.keys,
    debug: options.debug,
    replace: options.replaceExisting,
  });
  const found = walk(pane);
  found.containers.forEach((c) => kit.wrap(c));
  found.tabs.forEach((t) => kit.wrapTab(t));
  for (const b of found.bindings) {
    kit.adopt(
      b.binding,
      b.object,
      b.key,
      b.readonly ? { readonly: true } : { label: b.binding.label ?? undefined },
    );
  }
  return finish(kit, options, true);
}

const kits = new WeakMap<object, unknown>();

/** The kit behind a `ui` handle, for adapters inside this package. */
export function kitOf<P extends Params>(ui: Ui<P>): Kit<P> {
  const kit = kits.get(ui);
  if (!kit) throw new Error("tweakpane-plus: not a ui handle");
  return kit as unknown as Kit<P>;
}

/**
 * Installs the features. `existing` is true for `attach`: controls already
 * exist, so a restored session must run effects to bring the scene along.
 */
function finish<P extends Params>(
  kit: Kit<P>,
  options: KitOptions<P>,
  existing: boolean,
): PaneKit<P> {
  if (options.toast !== false) {
    const toast = createToast(() => kit.pane.element, options.toast);
    kit.notify = toast.show;
    kit.addDisposer(toast.dispose);
  }
  const storage = options.storage === false ? null : (options.storage ?? {});
  // With storage off, presets still work for the session, in memory.
  const store = createStore(
    kit.id,
    storage ? storage.storage : memoryStorage(),
    (m, c) => kit.notify(m, c),
  );
  const session: Session | null =
    storage && options.session !== false
      ? installSession(kit, store, storage, existing)
      : null;
  installDynamicProps(kit);
  if (options.mobile !== false)
    installMobileCollapse(kit, options.mobile ?? SMALL_SCREEN);
  if (options.resetButtons !== false) installResetButtons(kit);
  const history =
    options.undo === false ? null : installUndo(kit, options.undo);
  if (options.keyboard !== false)
    installKeyboard(kit, history, options.keyboard ?? {});
  const presets = installPresets(kit, store, storage ?? {});
  const actions = installActions(kit, session, store);
  const sharing = installSharing(
    kit,
    presets,
    session,
    {
      recipes: options.presets,
      file: options.presetsFile,
      drop: options.drop,
      version: storage?.version ?? 1,
    },
    existing,
  );
  const ui = makeUi(kit, { history, session, presets, actions, sharing });
  kits.set(ui, kit);
  if (options.appendPanels !== false) appendPanels(kit, presets, actions);
  options.hot?.dispose(() => ui.dispose());
  return Object.assign(ui, { ui });
}

/**
 * Appends the Presets folder, collapsed, once the author's synchronous setup
 * has run, unless the author placed it with `ui.addPresets`.
 */
function appendPanels<P extends Params>(
  kit: Kit<P>,
  presets: PresetsInternal<P>,
  actions: Actions,
): void {
  queueMicrotask(() => {
    if (kit.disposed) return;
    const pane = kit.pane as PlusPane<P>;
    const add = (title: string) => {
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

interface Features<P extends Params> {
  history: UndoHistory | null;
  session: Session | null;
  presets: PresetsInternal<P>;
  actions: Actions;
  sharing: Sharing;
}

function defaultLabel(keys: string[]): string {
  return keys.length === 1 ? keys[0]! : "Change";
}

function installKeyboard<P extends Params>(
  kit: Kit<P>,
  history: UndoHistory | null,
  options: KeyboardOptions,
): void {
  const undo = options.undo ?? "mod+z";
  const redo = options.redo ?? ["mod+shift+z", "mod+y"];
  const hide = options.hide ?? "h";
  const win = kit.pane.document.defaultView;
  if (!win) return;
  kit.addDisposer(
    onShortcut(win, (event) => {
      if (history && matches(event, undo)) return (history.undo(), true);
      if (history && matches(event, redo)) return (history.redo(), true);
      if (matches(event, hide)) {
        togglePanel(
          kit,
          options.hideMode ?? "pane",
          options.hideClass ?? "tpp-hidden",
        );
        return true;
      }
      return false;
    }),
  );
}

function makeUi<P extends Params>(
  kit: Kit<P>,
  { history, presets, actions, sharing }: Features<P>,
): Ui<P> {
  function transaction<T>(label: string, fn?: () => T): T | TransactionHandle {
    const handle = kit.begin(label);
    if (!fn) return handle;
    let result: T;
    try {
      result = fn();
    } catch (error) {
      handle.end();
      throw error;
    }
    if (result instanceof Promise) {
      return result.finally(() => handle.end()) as T;
    }
    handle.end();
    return result;
  }

  return {
    pane: kit.pane as PlusPane<P>,
    params: kit.params,
    set(patch, options) {
      kit.apply(patch, {
        label: options?.label ?? defaultLabel(Object.keys(patch)),
        source: "set",
      });
    },
    transaction: transaction as Ui<P>["transaction"],
    bind(container, key, options, settings) {
      if (settings) kit.declare(key, settings);
      return (container as Pane).addBinding(
        kit.params,
        key as never,
        options as never,
      );
    },
    undo: () => history?.undo() ?? false,
    redo: () => history?.redo() ?? false,
    reset(key) {
      if (key === undefined) actions.resetAll();
      else resetKey(kit, key, `Reset ${key}`);
    },
    forgetSession() {
      actions.forgetSession();
    },
    addActions(container) {
      actions.mount(container as Pane);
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
      },
    },
    addPresets(container) {
      presets.mount(container as Pane);
    },
    notify(message, category) {
      kit.notify(message, category);
    },
    dispose() {
      kit.dispose();
    },
  };
}
