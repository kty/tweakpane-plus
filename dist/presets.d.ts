import { Pane } from 'tweakpane';
import { AttachOptions, PaneKit } from './index.js';
export { PresetBundle, PresetInfo, PresetRecipe, PresetRecipes, PresetSource, PresetsApi, StoredPresets } from './index.js';
import { Params } from './index.js';
import '@tweakpane/core';

/**
 * The preset library on its own: `withPresets(pane, params, { id })`. Presets
 * are stored; the session is not. The folder is appended unless placed with
 * `ui.addPresets`.
 */

declare function withPresets<P extends Params>(pane: Pane, params: P, options: AttachOptions<P>): PaneKit<P>;

export { withPresets };
