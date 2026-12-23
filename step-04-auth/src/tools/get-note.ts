import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import {
  formatNoteText,
  getNoteInputSchema,
  getNoteOutputSchema,
  noteKey,
  parseStoredNote
} from "../notes.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true
  };
}

export function registerGetNoteTool(
  server: McpServer,
  requestContext?: TrustedMcpContext,
): void {
  server.registerTool(
    "get_note",
    {
      title: "Get note",
      description:
        "Retrieve one Stockroom account note by its ID. Use this when the user asks to read, open, or show a specific note. If you do not know the ID, call list_notes first to find it.",
      inputSchema: getNoteInputSchema,
      outputSchema: getNoteOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ id }) => {
      if (!requestContext) {
        return errorResult("Forbidden (403): trusted request context is unavailable.");
      }
      const notesKv = env.NOTES;
      if (!notesKv) {
        return errorResult(
          "Notes storage is not configured. Add a KV binding named NOTES and try again."
        );
      }

      let raw: string | null;
      try {
        raw = await notesKv.get(noteKey(requestContext, id), "text");
      } catch {
        return errorResult("Could not read the note right now. Please try again.");
      }

      if (raw === null) {
        return errorResult(
          `No note was found with ID "${id}". Use list_notes to see available note IDs.`
        );
      }

      const note = parseStoredNote(raw);
      if (!note) {
        return errorResult(
          `The note with ID "${id}" is stored in an unreadable format. Use list_notes to check available notes.`
        );
      }

      return {
        content: [{ type: "text", text: formatNoteText(note) }],
        structuredContent: { note }
      };
    }
  );
}
