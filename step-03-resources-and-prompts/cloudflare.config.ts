import { defineConfig, bindings } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-03",
    compatibilityDate: "2026-12-16",
    entrypoint,
    env: {
      NOTES: bindings.kv({
        id: "d22bd95232bf44d19fbbbaf3d6f9cf77"
      }),
    },
  },
});
