import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { embedText } from "../embeddings.js";
import { forTenant } from "../db.js";
import {
  addPolicyDocumentInputSchema, addPolicyDocumentOutputSchema, chunkPolicyDocument,
  findProductsInputSchema, findProductsOutputSchema, runProductSearch,
  runPolicySearch, searchPolicyInputSchema, searchPolicyOutputSchema,
  replacePolicyDocument,
} from "../policy-search.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) { return { content: [{ type: "text" as const, text: message }], isError: true }; }
function databaseEnvironment() { return { HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }; }

export function registerRetrievalTools(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("search_sales_policy", {
    title: "Search sales policy",
    description: "Search the authenticated company's sales policies by meaning. Returns up to three cited passages or explicitly abstains when no passage reaches the threshold.",
    inputSchema: searchPolicyInputSchema,
    outputSchema: searchPolicyOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const embedding = await embedText(env.AI, input.question);
      const result = await forTenant(databaseEnvironment(), requestContext, (client) => runPolicySearch(client, requestContext.orgId, embedding, input.threshold));
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch { return errorResult("Unable to search the company's sales policies."); }
  });

  server.registerTool("find_products", {
    title: "Find products by meaning",
    description: "Find products in the authenticated company's catalog by meaning using their descriptions. Results are tenant-scoped and may abstain when no description reaches the threshold.",
    inputSchema: findProductsInputSchema,
    outputSchema: findProductsOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const embedding = await embedText(env.AI, input.query);
      const result = await forTenant(databaseEnvironment(), requestContext, (client) => runProductSearch(client, requestContext.orgId, embedding, input.threshold));
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch { return errorResult("Unable to search the company's product descriptions."); }
  });

  server.registerTool("add_policy_document", {
    title: "Add a policy document",
    description: "Replace one policy document for the authenticated company. Admins only; the document is split into numbered rules, embedded and replaced atomically.",
    inputSchema: addPolicyDocumentInputSchema,
    outputSchema: addPolicyDocumentOutputSchema,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    if (!requestContext || requestContext.role !== "admin") return errorResult("Forbidden (403): only company admins may add policy documents.");
    try {
      const rules = chunkPolicyDocument(input.content);
      const passages = await Promise.all(rules.map(async (content, index) => ({ line: index + 1, content, embedding: await embedText(env.AI, content) })));
      const result = await forTenant(databaseEnvironment(), requestContext, (client) => replacePolicyDocument(client, requestContext.orgId, { documentId: input.documentId, title: input.title }, passages));
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    } catch { return errorResult("Unable to replace the policy document."); }
  });
}
