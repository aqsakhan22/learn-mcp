import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { forTenant } from "../db.js";
import { businessQuestionSchema, runBusinessQuestion } from "../business-queries.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

const businessRowSchema = z.record(z.string(), z.union([z.string(), z.number(), z.null()]));
const answerOutputSchema = z.object({ question: businessQuestionSchema, rows: z.array(businessRowSchema) });
function errorResult(message: string) { return { content: [{ type: "text" as const, text: message }], isError: true }; }

export function registerAnswerBusinessQuestionTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("answer_business_question", {
    title: "Answer a business question",
    description: "Answer one of ten predefined business questions with a fixed, tenant-scoped PostgreSQL query. The question selects reviewed SQL; arbitrary SQL and organization identifiers are not accepted.",
    inputSchema: z.object({ question: businessQuestionSchema }).strict(), outputSchema: answerOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ question }) => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    try {
      const rows = await forTenant({ HYPERDRIVE: env.HYPERDRIVE, HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE }, requestContext, (client) => runBusinessQuestion(client, question, requestContext.orgId));
      const value = { question, rows };
      return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
    } catch { return errorResult("Unable to answer the business question from the company database."); }
  });
}
