import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-07",
    compatibilityDate: "2026-12-29",
    entrypoint,
    env: {
      AUTH_DB: bindings.d1({
        id: "8fe17699-ec96-4342-b075-7e3f4a5442a8",
      }),
      HYPERDRIVE: bindings.hyperdrive({
        id: "b8e58a6566e14aa182bf91787805a038",
        dev: {
          connectionString: process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING,
        },
      }),
      HYPERDRIVE_ENTERPRISE: bindings.hyperdrive({
        id: "35199c6263354107b48f4245d53a2fbc",
        dev: {
          connectionString: process.env.HYPERDRIVE_ENTERPRISE_LOCAL_CONNECTION_STRING,
        },
      }),
      SETTINGS: bindings.kv({
        id: "f96dfffa91664d0eb696689d62dea600",
      }),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.text(
        "https://learn-mcp-step-07.aqsakhan-dev.workers.dev",
      ),
    },
  },
});
