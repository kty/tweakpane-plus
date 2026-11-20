import type {
  Bindable,
  BindingApi,
  BindingParams,
  FolderApi,
  FolderParams,
  TabApi,
  TabPageApi,
  TabPageParams,
  TabParams,
} from "@tweakpane/core";
import type { Pane } from "tweakpane";

/** A value, or a function of the params that is re-evaluated after every change. */
export type Dynamic<P, T> = T | ((params: P) => T);

/** `Omit` that keeps a union a union and keeps index signatures. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? { [Q in keyof T as Q extends K ? never : Q]: T[Q] }
  : never;

/*
 * The object types below are written inline on purpose: TypeScript prints an
 * inline literal type in full in its error message, so passing a function to
 * `min` reads as the explanation itself.
 */

/** Tweakpane's binding params, with `hidden` / `disabled` / `label` widened to functions of the params. */
export type PlusBindingParams<P> = DistributiveOmit<
  BindingParams,
  "hidden" | "disabled" | "label" | "min" | "max" | "step" | "options"
> & {
  hidden?: Dynamic<P, boolean>;
  disabled?: Dynamic<P, boolean>;
  label?: Dynamic<P, string>;
  min?:
    | number
    | {
        "min cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
      };
  max?:
    | number
    | {
        "max cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
      };
  step?:
    | number
    | {
        "step cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
      };
  options?:
    | { [text: string]: unknown }
    | Array<{ text: string; value: unknown }>
    | {
        "options cannot be a function: Tweakpane fixes min, max, step and options when it builds the control, so they cannot follow params": never;
      };
};

/** Tweakpane's folder params, with `hidden` / `disabled` / `title` widened to functions of the params. */
export type PlusFolderParams<P> = Omit<
  FolderParams,
  "hidden" | "disabled" | "title"
> & {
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
export interface PlusPane<P> extends Pane {
  addBinding<O extends Bindable, Key extends keyof O>(
    object: O,
    key: Key,
    params?: PlusBindingParams<P>,
  ): BindingApi<unknown, O[Key]>;
  addFolder(params: PlusFolderParams<P>): PlusFolder<P>;
  addTab(params: TabParams): PlusTab<P>;
}

export interface PlusFolder<P> extends FolderApi {
  addBinding<O extends Bindable, Key extends keyof O>(
    object: O,
    key: Key,
    params?: PlusBindingParams<P>,
  ): BindingApi<unknown, O[Key]>;
  addFolder(params: PlusFolderParams<P>): PlusFolder<P>;
  addTab(params: TabParams): PlusTab<P>;
}

export interface PlusTabPage<P> extends TabPageApi {
  addBinding<O extends Bindable, Key extends keyof O>(
    object: O,
    key: Key,
    params?: PlusBindingParams<P>,
  ): BindingApi<unknown, O[Key]>;
  addFolder(params: PlusFolderParams<P>): PlusFolder<P>;
  addTab(params: TabParams): PlusTab<P>;
}

export interface PlusTab<P> extends TabApi {
  readonly pages: PlusTabPage<P>[];
  addPage(params: TabPageParams): PlusTabPage<P>;
}

/** Any container the kit hands back. */
export type PlusContainer<P> = PlusPane<P> | PlusFolder<P> | PlusTabPage<P>;
