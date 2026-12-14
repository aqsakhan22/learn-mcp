import { McpServer } from "@modelcontextprotocol/server";

import { registerGetTimeTool } from "./tools/get-time.js";
import { registerGreetTool } from "./tools/greet.js";

// Per-request factory: builds a fresh MCP server and registers tools for that
// request only. Nothing request-specific is stored at module scope.
export function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "0.1.0"
  });

  registerGreetTool(server);
  registerGetTimeTool(server);

  return server;
}
