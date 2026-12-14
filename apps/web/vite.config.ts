import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Shared packages are consumed as TS source — no build step in the
      // monorepo. (The crypto package's WASM binary is prebuilt + committed.)
      "@exchange/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
      "@exchange/crypto": fileURLToPath(
        new URL("../../packages/crypto/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
  },
});
