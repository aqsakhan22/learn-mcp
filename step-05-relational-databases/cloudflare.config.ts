import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-05",
    compatibilityDate: "2026-12-24",
    entrypoint,
    env: {
      AUTH_DB: bindings.d1({
        id: "586d150e-bb7a-40f5-acd7-189f8d3a6ab5",
      }),
      DATABASE_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.text(
        "https://learn-mcp-step-05.aqsakhan-dev.workers.dev",
      ),
    },
  },
});
