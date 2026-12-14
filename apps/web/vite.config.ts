import { defineConfig, type PluginOption } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Dev-only debugging instruments (temporary, while chasing the stale-UI
// report): stamp each server instance's start time into the page, and log
// document requests so we can see which browsers actually reach this server.
const SERVER_STARTED_AT = new Date().toISOString();

const requestLog: PluginOption = {
  name: "katarou-request-log",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const url = req.url ?? "";
      if (url === "/" || url === "/index.html" || url.startsWith("/src/main.tsx")) {
        const ua = (req.headers["user-agent"] ?? "?").slice(0, 90);
        console.log(`[req] ${new Date().toISOString()} ${url} :: ${ua}`);
      }
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), requestLog],
  define: {
    __DEV_SERVER_STARTED_AT__: JSON.stringify(SERVER_STARTED_AT),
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
