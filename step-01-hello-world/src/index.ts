import { createMcpHandler } from "agents/mcp/server";

import { createServer } from "./server.js";

// Created once at module level; the factory builds a new McpServer per request.
const handler = createMcpHandler(createServer);

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handler(request, env, ctx);
  }
} satisfies ExportedHandler<Env>;
