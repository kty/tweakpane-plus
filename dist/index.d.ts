import { Pane } from 'tweakpane';
import { Bindable, BindingParams, BindingApi, FolderParams, FolderApi, TabParams, TabApi, TabPageApi, TabPageParams, TpPluginBundle } from '@tweakpane/core';
import { P as Params, K as KeysConfig, T as ToastOptions, a as ParamKey, C as Container, d as KeySettings, c as ToastCategory } from './toast-Bg6aIz0M.js';
export { e as ChangeSource, E as Effect } from './toast-Bg6aIz0M.js';

/** An open transaction, for gestures that span several events (a canvas drag). */
interface TransactionHandle {
    /** Closes the transaction: deferred effects run, and one undo entry lands. */
    end(): void;
}

interface UndoOptions {
    /** How many entries to keep. Default 200. */
    limit?: number;
}

/**
 * Keyboard shortcuts. The kit registers undo, redo and hide only, each
 * configurable or `false`, and all of them stand aside while the user types.
 */
/** A combo such as `"mod+z"`, `"mod+shift+z"` or `"h"`. `mod` is ⌘ or Ctrl. */
type Shortcut = string | string[] | false;
/**
 * Whether a key event is part of typing: focus in a text field, a textarea, a
 * select or contenteditable content. Exported for host key handlers.
 */
declare function isTyping(target?: EventTarget | null | undefined): boolean;
/** The kit registers these shortcuts only. Each takes a combo, a list of combos, or `false`. */
interface KeyboardOptions {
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

interface StorageOptions {
    /** The params schema version stored with the session. Default 1. */
    version?: number;
    /** Carries stored values forward when `version` changed (renames, unit changes). */
    migrate?: (values: Record<string, unknown>, fromVersion: number) => Record<string, unknown>;
    /** Auto-save delay in ms. Default 300. Tab hide and unload flush immediately. */
    debounce?: number;
    /** Where to store. Default `localStorage`. */
    storage?: Storage;
    /** Rewrites the values about to be saved, e.g. to persist a stashed value instead of the live one. */
    beforeSave?: (values: Record<string, unknown>) => Record<string, unknown>;
}
/** The stored session: `tweakpane-plus:<id>:session`. */
interface StoredSession {
    version: number;
    values: Record<string, unknown>;
}

/** Where a preset came from. Only saved presets can be removed. */
type PresetSource = "saved" | "code" | "file";
interface PresetInfo {
    name: string;
    source: PresetSource;
    /** `true` when applying it changes only the keys it names. */
    partial: boolean;
}
/** The stored library: `tweakpane-plus:<id>:presets`. */
interface StoredPresets {
    version: number;
    presets: Record<string, {
        values: Record<string, unknown>;
        savedAt: number;
    }>;
}
interface PresetsApi {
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

/** A code recipe: a patch by default, or with `partial: false` a full replacement. */
interface PresetRecipe<P> {
    values: Partial<P>;
    /** `false` makes applying it put every param it does not name back to its default. */
    partial?: boolean;
}
/** Code-defined presets: `{ calm: { speed: 2 } }`, or `{ base: { values: {...}, partial: false } }`. */
type PresetRecipes<P> = Record<string, Partial<P> | PresetRecipe<P>>;
/** The file an export writes and `presets.json` holds. */
interface PresetBundle {
    format: "tweakpane-plus/presets";
    version: number;
    presets: Record<string, {
        values: Record<string, unknown>;
        partial?: boolean;
    }>;
}

/** A value, or a function of the params that is re-evaluated after every change. */
type Dynamic<P, T> = T | ((params: P) => T);
/** `Omit` that keeps a union a union and keeps index signatures. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? {
    [Q in keyof T as Q extends K ? never : Q]: T[Q];
} : never;
/** Tweakpane's binding params, with `hidden` / `disabled` / `label` widened to functions of the params. */
type PlusBindingParams<P> = DistributiveOmit<BindingParams, "hidden" | "disabled" | "label" | "min" | "max" | "step" | "options"> & {
    hidden?: Dynamic<P, boolean>;
    disabled?: Dynamic<P, boolean>;
    label?: Dynamic<P, string>;
    min?: number | {
        "min cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
    };
    max?: number | {
        "max cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
    };
    step?: number | {
        "step cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
    };
    options?: {
        [text: string]: unknown;
    } | Array<{
        text: string;
        value: unknown;
    }> | {
        "options cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
    };
};
/** Tweakpane's folder params, with `hidden` / `disabled` / `title` widened to functions of the params. */
type PlusFolderParams<P> = Omit<FolderParams, "hidden" | "disabled" | "title"> & {
    title: Dynamic<P, string>;
    hidden?: Dynamic<P, boolean>;
    disabled?: Dynamic<P, boolean>;
};
/**
 * The pane, folders and tab pages the kit hands back: the real Tweakpane
 * objects, with container methods typed against the params object. They
 * extend Tweakpane's own types, so they still go anywhere a `Pane` or a
 * `FolderApi` is expected.
 */
interface PlusPane<P> extends Pane {
    addBinding<O extends Bindable, Key extends keyof O>(object: O, key: Key, params?: PlusBindingParams<P>): BindingApi<unknown, O[Key]>;
    addFolder(params: PlusFolderParams<P>): PlusFolder<P>;
    addTab(params: TabParams): PlusTab<P>;
}
interface PlusFolder<P> extends FolderApi {
    addBinding<O extends Bindable, Key extends keyof O>(object: O, key: Key, params?: PlusBindingParams<P>): BindingApi<unknown, O[Key]>;
    addFolder(params: PlusFolderParams<P>): PlusFolder<P>;
    addTab(params: TabParams): PlusTab<P>;
}
interface PlusTabPage<P> extends TabPageApi {
    addBinding<O extends Bindable, Key extends keyof O>(object: O, key: Key, params?: PlusBindingParams<P>): BindingApi<unknown, O[Key]>;
    addFolder(params: PlusFolderParams<P>): PlusFolder<P>;
    addTab(params: TabParams): PlusTab<P>;
}
interface PlusTab<P> extends TabApi {
    readonly pages: PlusTabPage<P>[];
    addPage(params: TabPageParams): PlusTabPage<P>;
}
/** Any container the kit hands back. */
type PlusContainer<P> = PlusPane<P> | PlusFolder<P> | PlusTabPage<P>;

/** Options shared by `createPane` and `attach`. */
interface KitOptions<P extends Params> {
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
    hot?: {
        dispose(callback: () => void): void;
    } | undefined;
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
interface CreatePaneConfig<P extends Params> extends KitOptions<P> {
    /** The params object. It stays the live object: the kit writes into it. */
    params: P;
    container?: HTMLElement;
    title?: string;
    expanded?: boolean;
    /** Third-party Tweakpane plugins, registered before anything binds. */
    plugins?: TpPluginBundle[];
}
interface AttachOptions<P extends Params> extends KitOptions<P> {
}
/** The `ui` handle. Every method is a plain closure, safe to destructure. */
interface Ui<P extends Params> {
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
    set(patch: Partial<P>, options?: {
        label?: string;
    }): void;
    /**
     * Everything inside becomes one undo entry; widgets update live throughout.
     * A function returning a promise keeps the transaction open until it settles.
     * Without a function, returns a handle to `end()` later (a canvas drag).
     */
    transaction<T>(label: string, fn: () => T): T;
    transaction(label: string): TransactionHandle;
    /** Binds a param with settings declared at the control; they merge over `keys`. */
    bind<K extends ParamKey<P>>(container: Container, key: K, options?: PlusBindingParams<P>, settings?: KeySettings<P>): BindingApi;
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
        export(options?: {
            download?: boolean;
        }): PresetBundle;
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
type PaneKit<P extends Params> = Ui<P> & {
    ui: Ui<P>;
};
/**
 * Creates a Tweakpane instance with every feature on.
 *
 * Only this path can capture defaults and restore the saved session before any
 * control exists, so there is no ordering rule for the author to get right.
 */
declare function createPane<P extends Params>(config: CreatePaneConfig<P>): PaneKit<P>;
/**
 * Enhances a pane created elsewhere. Controls already on it are tracked when
 * they bind to `params`; defaults are captured now, from `params` as it is.
 */
declare function attach<P extends Params>(pane: Pane, params: P, options: AttachOptions<P>): PaneKit<P>;

export { Container, KeySettings, KeysConfig, ParamKey, Params, ToastCategory, ToastOptions, attach, createPane, isTyping };
export type { AttachOptions, CreatePaneConfig, Dynamic, KeyboardOptions, KitOptions, PaneKit, PlusBindingParams, PlusContainer, PlusFolder, PlusFolderParams, PlusPane, PlusTab, PlusTabPage, PresetBundle, PresetInfo, PresetRecipe, PresetRecipes, PresetSource, PresetsApi, Shortcut, StorageOptions, StoredPresets, StoredSession, TransactionHandle, Ui, UndoOptions };
