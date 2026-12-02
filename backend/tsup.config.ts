import { cpSync, existsSync } from "node:fs";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node22",
  clean: true,
  sourcemap: true,
  // the shared package ships as TypeScript source, so it must be bundled
  noExternal: ["@deep-notes/shared"],
  // the material library ("Rak materi") travels inside dist, which the server update already copies
  async onSuccess() {
    if (existsSync("library")) cpSync("library", "dist/library", { recursive: true });
  },
});
