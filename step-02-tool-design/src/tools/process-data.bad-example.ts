// DEMONSTRATION ONLY — do not register in server.ts and never use in production.
// This file intentionally shows bad MCP tool design for Step 02 comparison.
// It is not imported by the active server, does not access KV/env, and must not be registered.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// Bad: vague name, no description, loose schema with no meaningful validation,
// no output schema, no annotations, and no structured output.
const badInputSchema = z
  .object({
    // z.any() is intentional here only to demonstrate a dangerously loose schema.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    title: z.any().optional(), // any: deliberate bad-example only; do not copy.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: z.any().optional(), // any: deliberate bad-example only; do not copy.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    priority: z.any().optional(), // any: deliberate bad-example only; do not copy.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tags: z.any().optional() // any: deliberate bad-example only; do not copy.
  })
  .passthrough();

export function registerProcessDataBadExample(server: McpServer): void {
  server.registerTool(
    "process_data",
    {
      title: "Process data",
      // Intentionally missing: description
      inputSchema: badInputSchema
      // Intentionally missing: outputSchema, annotations
    },
    async () => {
      // Non-operational by design: does not read or write KV.
      return {
        content: [
          {
            type: "text",
            text: "Demonstration-only bad example. This tool is not connected to storage and must not be used."
          }
        ],
        isError: true
      };
    }
  );
}
