// The portable viewer opens from disk, where Chromium blocks module imports.
import { fileURLToPath } from "node:url";
import { build } from "vite";

const orchard = fileURLToPath(new URL("../../orchard/", import.meta.url));
await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    outDir: orchard + "dist",
    lib: {
      entry: orchard + "progression.ts",
      name: "progression",
      formats: ["iife"],
      fileName: () => "progression.js",
    },
  },
});
