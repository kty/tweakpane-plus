import type {
  BindingApi,
  FolderApi,
  TabApi,
  TabPageApi,
} from "@tweakpane/core";
import type { Pane } from "tweakpane";

/** A flat params object. Everything in it is persisted, preset-able and undoable. */
export type Params = object;

/** The string keys of a params object. */
export type ParamKey<P> = Extract<keyof P, string>;

/**
 * Rebuild work for one or more params. Runs once per change batch, however many
 * of its keys changed, with the keys that changed.
 */
export type Effect<P> = (params: P, keys: ParamKey<P>[]) => void;

/** Per-param settings. Declared centrally in `keys`, or at the control via `ui.bind`. */
export interface KeySettings<P> {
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
export type KeysConfig<P> = { [K in ParamKey<P>]?: KeySettings<P> };

/** Where a change came from. */
export type ChangeSource =
  | "edit"
  | "set"
  | "transaction"
  | "undo"
  | "redo"
  | "reset"
  | "preset"
  | "restore"
  | "drop";

/** One param's movement in a commit; both sides are private deep clones. */
export interface DiffEntry {
  from: unknown;
  to: unknown;
}

export type Diff<P> = { [K in ParamKey<P>]?: DiffEntry };

/** A finished change: one undo entry's worth. */
export interface Commit<P> {
  label: string;
  source: ChangeSource;
  diff: Diff<P>;
}

/** Any Tweakpane container the kit can wrap. */
export type Container = Pane | FolderApi | TabPageApi;

export type { BindingApi, FolderApi, Pane, TabApi, TabPageApi };

/** Toast categories that can be switched off individually. */
export type ToastCategory = "undo" | "preset" | "reset" | "storage" | "info";
