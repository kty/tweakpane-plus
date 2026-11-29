import {
  attachOnly
} from "./chunk-ZTZ3A3FL.js";
import {
  isTyping
} from "./chunk-SCRX3NTT.js";
import "./chunk-HZKOKXEI.js";

// src/undo.ts
function withUndo(pane, params, options) {
  return attachOnly(pane, params, options, {
    undo: {},
    keyboard: { hide: false },
    toast: {}
  });
}
export {
  isTyping,
  withUndo
};
//# sourceMappingURL=undo.js.map