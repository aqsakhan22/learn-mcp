import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-09",
    compatibilityDate: "2026-12-30",
    entrypoint,
    env: {
      AUTH_DB: bindings.d1({
        id: "7879d42e-7407-445d-a4b1-8a66d638cfe8",
      }),
      HYPERDRIVE: bindings.hyperdrive({
        id: "80cdd2b448fa460aae2976fe075f84b8",
        dev: {
          connectionString: process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING,
        },
      }),
      HYPERDRIVE_ENTERPRISE: bindings.hyperdrive({
        id: "40e4bb354a7a4ad184bf7ff8a6da7931",
        dev: {
          connectionString: process.env.HYPERDRIVE_ENTERPRISE_LOCAL_CONNECTION_STRING,
        },
      }),
      SETTINGS: bindings.kv({
        id: "f8dfb10c37244ef685d3e3a489f737f9",
      }),
      AI: bindings.ai(),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.text(
        "https://learn-mcp-step-09.aqsakhan-dev.workers.dev",
      ),
    },
  },
});
