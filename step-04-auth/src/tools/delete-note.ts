import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import { deleteNoteInputSchema, deleteNoteOutputSchema, noteKey } from "../notes.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true
  };
}

export function registerDeleteNoteTool(
  server: McpServer,
  onNotesChanged: () => void = () => {},
  requestContext?: TrustedMcpContext,
): void {
  server.registerTool(
    "delete_note",
    {
      title: "Delete note",
      description:
        "Permanently delete a Stockroom account note by its ID. Use this only when the user clearly asks to delete or remove a specific note. This cannot be undone. If you do not know the ID, call list_notes first to confirm the right note.",
      inputSchema: deleteNoteInputSchema,
      outputSchema: deleteNoteOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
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

      let existing: string | null;
      try {
        existing = await notesKv.get(noteKey(requestContext, id), "text");
      } catch {
        return errorResult("Could not check the note right now. Please try again.");
      }

      if (existing === null) {
        return errorResult(
          `No note was found with ID "${id}". Use list_notes to see available note IDs. Nothing was deleted.`
        );
      }

      try {
        await notesKv.delete(noteKey(requestContext, id));
      } catch {
        return errorResult(`Could not delete note "${id}" right now. Please try again.`);
      }

      onNotesChanged();

      return {
        content: [
          {
            type: "text",
            text: `Deleted note ${id}.`
          }
        ],
        structuredContent: { deletedId: id, deleted: true }
      };
    }
  );
}
