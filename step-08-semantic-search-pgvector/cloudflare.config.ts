import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-08",
    compatibilityDate: "2026-12-30",
    entrypoint,
    env: {
      AUTH_DB: bindings.d1({
        id: "f60a22a2-5bc6-4e7b-977c-d0bdcb4fcadf",
      }),
      HYPERDRIVE: bindings.hyperdrive({
        id: "55631269f9394e65a6b645623c3f8f62",
        dev: {
          connectionString: process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING,
        },
      }),
      HYPERDRIVE_ENTERPRISE: bindings.hyperdrive({
        id: "0e147e6bd1ac46d2a50a68d4637e7e73",
        dev: {
          connectionString: process.env.HYPERDRIVE_ENTERPRISE_LOCAL_CONNECTION_STRING,
        },
      }),
      SETTINGS: bindings.kv({
        id: "dd9db0e55fc2431b8c39f8bc496e0b5f",
      }),
      AI: bindings.ai(),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.text(
        "https://learn-mcp-step-08.aqsakhan-dev.workers.dev",
      ),
    },
  },
});
