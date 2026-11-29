import { Pane } from 'tweakpane';
import { AttachOptions, PaneKit } from './index.js';
import { Params } from './index.js';
import '@tweakpane/core';

/**
 * Per-row ↺ buttons on their own: `withReset(pane, params, { id })`. Each
 * returns its param to the default captured now (or `defaults`) and runs its
 * effect.
 */

declare function withReset<P extends Params>(pane: Pane, params: P, options: AttachOptions<P>): PaneKit<P>;

export { withReset };
