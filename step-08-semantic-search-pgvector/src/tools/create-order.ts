import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { forTenant } from "../db.js";
import {
  createOrderInputSchema,
  createOrderOutputSchema,
  RecoverableOrderError,
  runCreateOrder,
} from "../order-queries.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerCreateOrderTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("create_order", {
    title: "Create an order",
    description: "Create one order for the authenticated company. Product prices are read from the trusted current catalog and copied into order_items as historical sale prices; organization IDs and unit prices are never accepted from the model.",
    inputSchema: createOrderInputSchema,
    outputSchema: createOrderOutputSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (input) => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const result = await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext, (client) =>
        runCreateOrder(client, requestContext.orgId, input),
      );
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) {
      if (error instanceof RecoverableOrderError) return errorResult(error.message);
      if (error instanceof Error && error.message.includes("uncertain")) return errorResult(error.message);
      return errorResult("The order could not be created; no committed order was reported.");
    }
  });
}
