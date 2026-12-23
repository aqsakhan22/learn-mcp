import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import {
  formatNoteSummaryLine,
  isNoteKey,
  listNotesInputSchema,
  listNotesOutputSchema,
  noteKey,
  notePrefix,
  parseStoredNote,
  toNoteSummary,
  type NoteSummary
} from "../notes.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true
  };
}

export function registerListNotesTool(
  server: McpServer,
  requestContext?: TrustedMcpContext,
): void {
  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List saved Stockroom account notes in KV key order (page by page). Use this when the user asks to see, browse, or find notes, or when you need a note ID before calling get_note or delete_note. Returns short note summaries (not full bodies), plus nextCursor and hasMore for pagination.",
      inputSchema: listNotesInputSchema,
      outputSchema: listNotesOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ limit, cursor }) => {
      if (!requestContext) {
        return errorResult("Forbidden (403): trusted request context is unavailable.");
      }
      const notesKv = env.NOTES;
      if (!notesKv) {
        return errorResult(
          "Notes storage is not configured. Add a KV binding named NOTES and try again."
        );
      }

      let listed: KVNamespaceListResult<unknown, string>;
      const prefix = notePrefix(requestContext);
      try {
        // KV list returns keys in lexicographic key order. We follow that order
        // and use KV's own cursor for pagination (no newest-first resorting).
        listed = cursor
          ? await notesKv.list({ prefix, limit, cursor })
          : await notesKv.list({ prefix, limit });
      } catch {
        if (cursor) {
          return errorResult(
            "Could not list notes using the provided cursor. The cursor may be invalid or expired, or there may be a temporary storage problem. Try again, or call list_notes again without cursor to start from the first page."
          );
        }
        return errorResult("Could not list notes right now. Please try again.");
      }

      const noteKeys = listed.keys.filter((entry) => isNoteKey(entry.name, requestContext));

      let values: Map<string, string | null>;
      try {
        values = noteKeys.length > 0
          ? await notesKv.get(noteKeys.map((entry) => entry.name), "text")
          : new Map<string, string | null>();
      } catch {
        return errorResult("Could not read notes right now. Please try again.");
      }

      // Preserve KV key order (the order returned by list).
      const notes: NoteSummary[] = [];
      for (const entry of noteKeys) {
        const raw = values.get(entry.name);
        if (typeof raw !== "string") {
          continue;
        }
        const note = parseStoredNote(raw);
        if (note && entry.name === noteKey(requestContext, note.id)) {
          notes.push(toNoteSummary(note));
        }
      }

      const nextCursor = listed.list_complete ? null : listed.cursor;
      const hasMore = !listed.list_complete;

      if (notes.length === 0) {
        const text = hasMore
          ? "No readable notes were found on this page. Use nextCursor to continue listing."
          : "No notes found. Use create_note to save the first note.";
        return {
          content: [{ type: "text", text }],
          structuredContent: { notes, nextCursor, hasMore }
        };
      }

      const lines = notes.map(formatNoteSummaryLine);
      const header = `Showing ${notes.length} note${notes.length === 1 ? "" : "s"} (KV key order):`;
      const footer = hasMore
        ? `More notes available. nextCursor: ${String(nextCursor)}`
        : "No more notes.";

      return {
        content: [{ type: "text", text: [header, ...lines, footer].join("\n") }],
        structuredContent: { notes, nextCursor, hasMore }
      };
    }
  );
}
