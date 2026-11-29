import {
  attachOnly
} from "./chunk-ZTZ3A3FL.js";
import "./chunk-SCRX3NTT.js";
import "./chunk-HZKOKXEI.js";

// src/persist.ts
function withPersist(pane, params, options) {
  return attachOnly(pane, params, options, {
    storage: options.storage || {},
    toast: {}
  });
}
export {
  withPersist
};
//# sourceMappingURL=persist.js.map