/**
 * Undo and redo on their own: `withUndo(pane, params, { id })`.
 * The edit pipeline comes along (it is what makes undo correct); nothing else does.
 */
import type { Pane } from "tweakpane";
import type { AttachOptions, PaneKit } from "./create.js";
import type { Params } from "./core/types.js";
import { attachOnly } from "./standalone/common.js";

export type { UndoOptions } from "./features/undo.js";
export { isTyping } from "./features/keyboard.js";

export function withUndo<P extends Params>(
  pane: Pane,
  params: P,
  options: AttachOptions<P>,
): PaneKit<P> {
  return attachOnly(pane, params, options, {
    undo: {},
    keyboard: { hide: false },
    toast: {},
  });
}
