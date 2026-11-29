import type { Pane } from "tweakpane";
import { attach, type AttachOptions, type PaneKit } from "../create.js";
import type { Params } from "../core/types.js";

/** Every feature off; a standalone entry turns its own back on. */
export const NOTHING = {
  toast: false,
  storage: false,
  resetButtons: false,
  undo: false,
  keyboard: false,
  mobile: false,
  appendPanels: false,
  presetsFile: false,
  drop: false,
} as const satisfies Partial<AttachOptions<Params>>;

export function attachOnly<P extends Params>(
  pane: Pane,
  params: P,
  options: AttachOptions<P>,
  enable: Partial<AttachOptions<P>>,
): PaneKit<P> {
  return attach(pane, params, { ...NOTHING, ...enable, ...options });
}
