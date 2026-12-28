import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-06",
    compatibilityDate: "2026-12-28",
    entrypoint,
    env: {
      AUTH_DB: bindings.d1({
        id: "c781b8b5-0cf2-4305-b319-8962b06b248b",
      }),
      HYPERDRIVE: bindings.hyperdrive({
        id: "ef6c1f4d39254e68a50c619bf9132663",
        dev: {
          connectionString: process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING,
        },
      }),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.text(
        "https://learn-mcp-step-06.aqsakhan-dev.workers.dev",
      ),
    },
  },
});
