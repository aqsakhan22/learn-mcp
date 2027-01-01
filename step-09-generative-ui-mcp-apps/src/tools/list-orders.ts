import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { env } from "cloudflare:workers";

import { forTenant } from "../db.js";
import { listOrdersInputSchema, listOrdersOutputSchema, runListOrders } from "../order-queries.js";
import type { TrustedMcpContext } from "../mcp-auth.js";
import { WIDGET_RESOURCES } from "../widgets/resources.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerListOrdersTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  registerAppTool(server, "list_orders", {
    title: "List orders",
    description: "Display a bounded, read-only table of the authenticated company's existing orders. Use this when the user asks to list, show, browse or filter orders by date, customer or product. Results are paginated deterministically; use nextCursor for another page. This tool never creates or changes orders.",
    inputSchema: listOrdersInputSchema,
    outputSchema: listOrdersOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: WIDGET_RESOURCES.ordersTable } },
  }, async (input) => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const result = await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext, (client) =>
        runListOrders(client, requestContext.orgId, input),
      );
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      const message = error instanceof Error && /date|cursor|filter/i.test(error.message)
        ? error.message
        : "Unable to list the company's orders.";
      return errorResult(message);
    }
  });
}
