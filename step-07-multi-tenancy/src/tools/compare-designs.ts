import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { forTenant } from "../db.js";
import { runDesignComparisonInTransaction, compareDesignsOutputSchema } from "../design-comparison.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerCompareDesignsTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("compare_designs", {
    title: "Compare flat and normalized designs",
    description: "Compare monthly revenue in the authenticated company's tenant-scoped flat and normalized sales data. This is read-only and reports differences and normalization findings; it never runs anomaly demonstrations.",
    inputSchema: z.object({}).strict(),
    outputSchema: compareDesignsOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const result = await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext, (client) =>
        runDesignComparisonInTransaction(client, requestContext.orgId),
        { isolationLevel: "repeatable read", readOnly: true },
      );
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch {
      return errorResult("Unable to compare the company's flat and normalized sales designs.");
    }
  });
}
