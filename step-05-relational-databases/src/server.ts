import { McpServer } from "@modelcontextprotocol/server";

import { registerListCompanyMembersTool } from "./tools/list-company-members.js";
import { registerDescribeSchemaTool } from "./tools/describe-schema.js";
import { registerAnswerBusinessQuestionTool } from "./tools/answer-business-question.js";
import { registerCompareDesignsTool } from "./tools/compare-designs.js";
import type { TrustedMcpContext } from "./mcp-auth.js";

// Per-request factory: builds a fresh MCP server and registers tools for that
// request only. Nothing request-specific is stored at module scope.
export function createServer(
  requestContext?: TrustedMcpContext,
): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-05",
    version: "0.1.0"
  });

  registerListCompanyMembersTool(server, requestContext);
  registerDescribeSchemaTool(server, requestContext);
  registerAnswerBusinessQuestionTool(server, requestContext);
  registerCompareDesignsTool(server, requestContext);

  return server;
}
