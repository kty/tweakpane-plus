import { Pane } from 'tweakpane';
import { AttachOptions, PaneKit } from './index.js';
export { UndoOptions, isTyping } from './index.js';
import { Params } from './index.js';
import '@tweakpane/core';

/**
 * Undo and redo on their own: `withUndo(pane, params, { id })`.
 * The edit pipeline comes along (it is what makes undo correct); nothing else does.
 */

declare function withUndo<P extends Params>(pane: Pane, params: P, options: AttachOptions<P>): PaneKit<P>;

export { withUndo };
