import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { forTenant } from "../db.js";
import { listOrdersInputSchema, listOrdersOutputSchema, runListOrders } from "../order-queries.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerListOrdersTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("list_orders", {
    title: "List orders",
    description: "List a bounded page of the authenticated company's orders with optional date, customer and product filters. Use nextCursor to request the next deterministic page.",
    inputSchema: listOrdersInputSchema,
    outputSchema: listOrdersOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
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
