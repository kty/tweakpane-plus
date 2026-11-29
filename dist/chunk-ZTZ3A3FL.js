import {
  attach
} from "./chunk-SCRX3NTT.js";

// src/standalone/common.ts
var NOTHING = {
  toast: false,
  storage: false,
  resetButtons: false,
  undo: false,
  keyboard: false,
  mobile: false,
  appendPanels: false,
  presetsFile: false,
  drop: false
};
function attachOnly(pane, params, options, enable) {
  return attach(pane, params, { ...NOTHING, ...enable, ...options });
}

export {
  attachOnly
};
//# sourceMappingURL=chunk-ZTZ3A3FL.js.map