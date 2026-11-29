import { FolderApi, TabPageApi } from '@tweakpane/core';
import { Pane } from 'tweakpane';

/** A flat params object. Everything in it is persisted, preset-able and undoable. */
type Params = object;
/** The string keys of a params object. */
type ParamKey<P> = Extract<keyof P, string>;
/**
 * Rebuild work for one or more params. Runs once per change batch, however many
 * of its keys changed, with the keys that changed.
 */
type Effect<P> = (params: P, keys: ParamKey<P>[]) => void;
/** Per-param settings. Declared centrally in `keys`, or at the control via `ui.bind`. */
interface KeySettings<P> {
    /** Rebuild work to run when this param changes. */
    effect?: Effect<P>;
    /** Effects this one already does; they are skipped when this one runs in the same batch. */
    covers?: Effect<P>[];
    /** `"change"` (default) runs on every change; `"last"` waits for the end of a drag. */
    on?: "change" | "last";
    /** `false` keeps this param out of undo history. */
    undo?: boolean;
    /** `false` keeps this param out of the saved session. */
    persist?: boolean;
    /** `false` keeps this param out of saved presets. */
    presets?: boolean;
}
/** The central per-param settings map. Unknown keys fail to compile. */
type KeysConfig<P> = {
    [K in ParamKey<P>]?: KeySettings<P>;
};
/** Where a change came from. */
type ChangeSource = "edit" | "set" | "transaction" | "undo" | "redo" | "reset" | "preset" | "restore" | "drop";
/** Any Tweakpane container the kit can wrap. */
type Container = Pane | FolderApi | TabPageApi;

/** Toast categories that can be switched off individually. */
type ToastCategory = "undo" | "preset" | "reset" | "storage" | "info";

interface ToastOptions {
    /** How long a message stays, in ms. Default 1800. */
    duration?: number;
    /** Switch categories off individually, e.g. `{ undo: false }`. */
    categories?: Partial<Record<ToastCategory, boolean>>;
}
interface Toast {
    show(message: string, category?: ToastCategory): void;
    dispose(): void;
}

export type { Container as C, Effect as E, KeysConfig as K, Params as P, ToastOptions as T, ParamKey as a, Toast as b, ToastCategory as c, KeySettings as d, ChangeSource as e };
