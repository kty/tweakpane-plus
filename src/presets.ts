/**
 * The preset library on its own: `withPresets(pane, params, { id })`. Presets
 * are stored; the session is not. The folder is appended unless placed with
 * `ui.addPresets`.
 */
import type { Pane } from "tweakpane";
import type { AttachOptions, PaneKit } from "./create.js";
import type { Params } from "./core/types.js";
import { attachOnly } from "./standalone/common.js";

export type {
  PresetsApi,
  PresetInfo,
  PresetSource,
  StoredPresets,
} from "./features/presets.js";
export type {
  PresetBundle,
  PresetRecipe,
  PresetRecipes,
} from "./features/sharing.js";

export function withPresets<P extends Params>(
  pane: Pane,
  params: P,
  options: AttachOptions<P>,
): PaneKit<P> {
  return attachOnly(pane, params, options, {
    storage: options.storage || {},
    session: false,
    toast: {},
    appendPanels: true,
    presetsFile: "presets.json",
    drop: true,
  });
}
