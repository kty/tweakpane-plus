import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    react: "src/react/index.ts",
    undo: "src/undo.ts",
    persist: "src/persist.ts",
    presets: "src/presets.ts",
    reset: "src/reset.ts",
    toast: "src/toast.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "es2022",
  external: ["tweakpane", "@tweakpane/core", "react"],
});
