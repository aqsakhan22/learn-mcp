import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-02",
    compatibilityDate: "2026-12-14",
    entrypoint,
    env: {
      NOTES: bindings.kv({
        id: "ff1f897c240643fd9f0dfaab69d6236b"
      }),
    },
  },
});