import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { forTenant } from "../db.js";
import { getSalesSummaryInputSchema, getSalesSummaryOutputSchema, runSalesSummary } from "../order-queries.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerGetSalesSummaryTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("get_sales_summary", {
    title: "Get sales summary",
    description: "Summarize the authenticated company's historical sales totals by month, product or customer. Results are bounded and calculated in PostgreSQL from order item prices stored at the time of each order.",
    inputSchema: getSalesSummaryInputSchema,
    outputSchema: getSalesSummaryOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const result = await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext, (client) =>
        runSalesSummary(client, requestContext.orgId, input),
      );
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const message = error instanceof Error && /date/i.test(error.message)
        ? error.message
        : "Unable to summarize the company's sales.";
      return errorResult(message);
    }
  });
}
