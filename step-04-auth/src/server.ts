import { McpServer } from "@modelcontextprotocol/server";

import { registerSummarizeNotesPrompt } from "./prompts/summarize-notes.js";
import { registerNoteResources } from "./resources/notes.js";
import { registerCreateNoteTool } from "./tools/create-note.js";
import { registerDeleteNoteTool } from "./tools/delete-note.js";
import { registerGetNoteTool } from "./tools/get-note.js";
import { registerListNotesTool } from "./tools/list-notes.js";

// Per-request factory: builds a fresh MCP server and registers tools for that
// request only. Nothing request-specific is stored at module scope.
export function createServer(onNotesChanged: () => void = () => {}): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-04",
    version: "0.1.0"
  });

  registerCreateNoteTool(server, onNotesChanged);
  registerGetNoteTool(server);
  registerListNotesTool(server);
  registerDeleteNoteTool(server, onNotesChanged);
  registerNoteResources(server);
  registerSummarizeNotesPrompt(server);

  return server;
}
