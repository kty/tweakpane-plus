import { RefObject } from 'react';
import { Params, ParamKey } from './index.js';
import { PaneKit, Ui, CreatePaneConfig } from './index.js';
import '@tweakpane/core';
import 'tweakpane';

interface UsePaneOptions<P extends Params> extends Omit<CreatePaneConfig<P>, "params" | "container"> {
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
type PaneBuilder<P extends Params> = (kit: PaneKit<P>) => void | (() => void);
interface PaneHandle<P extends Params> {
    /** The params object. One object for the component's whole life; read it in render loops. */
    params: P;
    /** The `ui` handle of the current pane. Methods throw before the pane has mounted. */
    ui: Ui<P>;
    /** The current pane, or `null` before mount and after unmount. */
    readonly pane: Ui<P>["pane"] | null;
    /** Re-renders this component when one param changes. */
    useParam<K extends ParamKey<P>>(key: K): P[K];
}
/**
 * Creates the pane on mount and disposes it on unmount. The params object is
 * created once and survives StrictMode's development double-mount, so values
 * set before the remount are kept, and only one pane exists afterwards.
 *
 * The builder and options are read when the pane mounts.
 */
declare function usePane<P extends Params>(defaultParams: P, builder: PaneBuilder<P>, options: UsePaneOptions<P>): PaneHandle<P>;
/** Subscribes a component to one param of a pane handle passed down as a prop. */
declare function useParam<P extends Params, K extends ParamKey<P>>(handle: PaneHandle<P>, key: K): P[K];

export { usePane, useParam };
export type { PaneBuilder, PaneHandle, UsePaneOptions };
