import { Pane } from 'tweakpane';
import { AttachOptions, PaneKit } from './index.js';
export { StorageOptions, StoredSession } from './index.js';
import { Params } from './index.js';
import '@tweakpane/core';

/**
 * Sessions that survive reload, on their own: `withPersist(pane, params, { id })`.
 * Values restore into `params` at once, and existing controls refresh.
 */

declare function withPersist<P extends Params>(pane: Pane, params: P, options: AttachOptions<P>): PaneKit<P>;

export { withPersist };
