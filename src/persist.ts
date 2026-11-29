/**
 * Sessions that survive reload, on their own: `withPersist(pane, params, { id })`.
 * Values restore into `params` at once, and existing controls refresh.
 */
import type { Pane } from "tweakpane";
import type { AttachOptions, PaneKit } from "./create.js";
import type { Params } from "./core/types.js";
import { attachOnly } from "./standalone/common.js";

export type { StorageOptions, StoredSession } from "./features/persist.js";

export function withPersist<P extends Params>(
  pane: Pane,
  params: P,
  options: AttachOptions<P>,
): PaneKit<P> {
  return attachOnly(pane, params, options, {
    storage: options.storage || {},
    toast: {},
  });
}
