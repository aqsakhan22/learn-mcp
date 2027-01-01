import { McpServer } from "@modelcontextprotocol/server";

import { registerListCompanyMembersTool } from "./tools/list-company-members.js";
import { registerDescribeSchemaTool } from "./tools/describe-schema.js";
import { registerAnswerBusinessQuestionTool } from "./tools/answer-business-question.js";
import { registerCompareDesignsTool } from "./tools/compare-designs.js";
import { registerListOrdersTool } from "./tools/list-orders.js";
import { registerGetSalesSummaryTool } from "./tools/get-sales-summary.js";
import { registerCreateOrderTool } from "./tools/create-order.js";
import { registerCompanyTools } from "./tools/company-tools.js";
import { registerRetrievalTools } from "./tools/retrieval-tools.js";
import { registerWidgetResources } from "./widgets/resources.js";
import type { TrustedMcpContext } from "./mcp-auth.js";

// Per-request factory: builds a fresh MCP server and registers tools for that
// request only. Nothing request-specific is stored at module scope.
export function createServer(
  requestContext?: TrustedMcpContext,
): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-09",
    version: "0.1.0"
  });

  registerListCompanyMembersTool(server, requestContext);
  registerDescribeSchemaTool(server, requestContext);
  registerAnswerBusinessQuestionTool(server, requestContext);
  registerCompareDesignsTool(server, requestContext);
  registerListOrdersTool(server, requestContext);
  registerGetSalesSummaryTool(server, requestContext);
  registerCreateOrderTool(server, requestContext);
  registerCompanyTools(server, requestContext);
  registerRetrievalTools(server, requestContext);
  registerWidgetResources(server);

  return server;
}
