import { McpServer } from "@modelcontextprotocol/server";

import { registerSummarizeNotesPrompt } from "./prompts/summarize-notes.js";
import { registerNoteResources } from "./resources/notes.js";
import { registerCreateNoteTool } from "./tools/create-note.js";
import { registerDeleteNoteTool } from "./tools/delete-note.js";
import { registerGetNoteTool } from "./tools/get-note.js";
import { registerListNotesTool } from "./tools/list-notes.js";
import { registerListCompanyMembersTool } from "./tools/list-company-members.js";
import type { TrustedMcpContext } from "./mcp-auth.js";

// Per-request factory: builds a fresh MCP server and registers tools for that
// request only. Nothing request-specific is stored at module scope.
export function createServer(
  onNotesChanged: () => void = () => {},
  requestContext?: TrustedMcpContext,
): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-04",
    version: "0.1.0"
  });

  registerCreateNoteTool(server, onNotesChanged, requestContext);
  registerGetNoteTool(server, requestContext);
  registerListNotesTool(server, requestContext);
  registerDeleteNoteTool(server, onNotesChanged, requestContext);
  registerListCompanyMembersTool(server, requestContext);
  registerNoteResources(server, requestContext);
  registerSummarizeNotesPrompt(server);

  return server;
}
