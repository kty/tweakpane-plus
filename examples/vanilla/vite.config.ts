import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// While developing, the example runs against the library source; `vite build`
// uses the built package, as a consumer would.
export default defineConfig(({ command }) => ({
  base: "./",
  build: { chunkSizeWarningLimit: 2000 },
  resolve:
    command === "serve"
      ? {
          alias: {
            "@kty/tweakpane-plus": fileURLToPath(
              new URL("../../src/index.ts", import.meta.url),
            ),
          },
        }
      : {},
}));
