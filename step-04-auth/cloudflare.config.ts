import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-04",
    compatibilityDate: "2026-12-18",
    entrypoint,
    env: {
      NOTES: bindings.kv({
        id: "8c2d5ddd953c473b8c294d6082f27463"
      }),
      AUTH_DB: bindings.d1({
        id: "783ec647-3b63-432a-bc70-ac8a32d786cf",
      }),
      BETTER_AUTH_URL: bindings.text(
  "https://learn-mcp-step-04.aqsakhan-dev.workers.dev"
     ),
      
    },
  },
});
