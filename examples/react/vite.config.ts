import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const src = (path: string) =>
  fileURLToPath(new URL(`../../src/${path}`, import.meta.url));

// While developing, the example runs against the library source; `vite build`
// uses the built package, as a consumer would.
export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [react()],
  resolve:
    command === "serve"
      ? {
          alias: [
            {
              find: "@kty/tweakpane-plus/react",
              replacement: src("react/index.ts"),
            },
            { find: "@kty/tweakpane-plus", replacement: src("index.ts") },
          ],
        }
      : {},
}));
