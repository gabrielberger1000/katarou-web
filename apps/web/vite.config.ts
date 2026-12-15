import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Authentication is needed on every visit. Keep the SDK cacheable
      // across UI releases, and let Vite preload it with the entry module.
      output: { manualChunks: { supabase: ["@supabase/supabase-js"] } },
    },
  },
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
