import {
  attachOnly
} from "./chunk-ZTZ3A3FL.js";
import "./chunk-SCRX3NTT.js";
import "./chunk-HZKOKXEI.js";

// src/presets.ts
function withPresets(pane, params, options) {
  return attachOnly(pane, params, options, {
    storage: options.storage || {},
    session: false,
    toast: {},
    appendPanels: true,
    presetsFile: "presets.json",
    drop: true
  });
}
export {
  withPresets
};
//# sourceMappingURL=presets.js.map