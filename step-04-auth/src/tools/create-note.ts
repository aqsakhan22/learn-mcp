import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import {
  createNoteInputSchema,
  createNoteOutputSchema,
  dedupeTags,
  formatNoteText,
  noteKey,
  type Note
} from "../notes.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true
  };
}

export function registerCreateNoteTool(
  server: McpServer,
  onNotesChanged: () => void = () => {},
  requestContext?: TrustedMcpContext,
): void {
  server.registerTool(
    "create_note",
    {
      title: "Create note",
      description:
        "Create a new Stockroom account note with a title and body. Use this when the user asks to save, add, or record a note. Optional fields: priority (low, medium, high; defaults to medium) and tags (up to 10 short labels). Returns the saved note including its server-generated ID and createdAt timestamp, which can be used later with get_note or delete_note.",
      inputSchema: createNoteInputSchema,
      outputSchema: createNoteOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    async ({ title, body, priority, tags }) => {
      if (!requestContext) {
        return errorResult("Forbidden (403): trusted request context is unavailable.");
      }
      const notesKv = env.NOTES;
      if (!notesKv) {
        return errorResult(
          "Notes storage is not configured. Add a KV binding named NOTES and try again."
        );
      }

      const note: Note = {
        id: crypto.randomUUID(),
        title,
        body,
        priority,
        tags: dedupeTags(tags),
        createdAt: new Date().toISOString()
      };

      try {
        await notesKv.put(noteKey(requestContext, note.id), JSON.stringify(note));
      } catch {
        return errorResult(
          "Could not confirm the note was saved due to a temporary storage problem. Please try again, and use list_notes to check whether a similar note was already created before retrying."
        );
      }

      onNotesChanged();

      return {
        content: [
          {
            type: "text",
            text: `Created note "${note.title}" (id: ${note.id}, priority: ${note.priority}).\n\n${formatNoteText(note)}`
          }
        ],
        structuredContent: { note }
      };
    }
  );
}
