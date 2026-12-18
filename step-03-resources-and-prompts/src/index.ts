import { createMcpHandler } from "agents/mcp/server";

import { createServer } from "./server.js";

let notifyResourcesChanged: () => void = () => {};

// Created once at module level; the factory builds a new McpServer per request.
const handler = createMcpHandler(() => createServer(notifyResourcesChanged));
notifyResourcesChanged = () => handler.notify.resourcesChanged();

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handler(request, env, ctx);
  }
} satisfies ExportedHandler<Env>;
