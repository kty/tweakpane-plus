/**
 * Per-row ↺ buttons on their own: `withReset(pane, params, { id })`. Each
 * returns its param to the default captured now (or `defaults`) and runs its
 * effect.
 */
import type { Pane } from "tweakpane";
import type { AttachOptions, PaneKit } from "./create.js";
import type { Params } from "./core/types.js";
import { attachOnly } from "./standalone/common.js";

export function withReset<P extends Params>(
  pane: Pane,
  params: P,
  options: AttachOptions<P>,
): PaneKit<P> {
  return attachOnly(pane, params, options, { resetButtons: true });
}
