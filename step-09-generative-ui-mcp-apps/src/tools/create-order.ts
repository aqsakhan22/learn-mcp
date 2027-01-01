import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { env } from "cloudflare:workers";

import { forTenant } from "../db.js";
import {
  createOrderInputSchema,
  createOrderOutputSchema,
  RecoverableOrderError,
  runCreateOrder,
} from "../order-queries.js";
import type { TrustedMcpContext } from "../mcp-auth.js";
import { WIDGET_RESOURCES } from "../widgets/resources.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerCreateOrderTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("create_order", {
    title: "Create an order",
    description: "Write exactly one order for the authenticated company after the customer and products have been supplied or confirmed. Use this for the final order submission, including an OrderForm submission; do not use it merely to display a form. Product prices come from the trusted current catalog and are copied into order_items as historical sale prices. Organization IDs and unit prices are never accepted from the model.",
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

  registerAppTool(server, "open_order_form", {
    title: "Open order form",
    description: "Open a blank, interactive order form for the authenticated company when the user wants to prepare or review an order. This read-only presentation tool performs no database query or write and never creates an order; only the user's explicit Submit action calls create_order.",
    inputSchema: z.object({}).strict(),
    outputSchema: z.object({ ready: z.literal(true) }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: WIDGET_RESOURCES.orderForm } },
  }, async () => ({
    content: [{ type: "text", text: "The order form is ready. No order has been created." }],
    structuredContent: { ready: true as const },
  }));
}
