import { ResourceNotFoundError, ResourceTemplate, type McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";

import {
  formatNoteText,
  getNoteInputSchema,
  noteKey,
  notePrefix,
  parseStoredNote,
  type Note
} from "../notes.js";
import type { TrustedMcpContext } from "../mcp-auth.js";

const NOTE_RESOURCE_TEMPLATE = "note://{id}";

function noteResourceUri(id: string): string {
  return `note://${id}`;
}

async function listNoteResources(requestContext: TrustedMcpContext): Promise<{
  resources: Array<{
    uri: string;
    name: string;
    title: string;
    description: string;
    mimeType: "text/plain";
  }>;
}> {
  const resources: Array<{
    uri: string;
    name: string;
    title: string;
    description: string;
    mimeType: "text/plain";
  }> = [];
  let cursor: string | undefined;

  do {
    const listed = cursor
      ? await env.NOTES.list({ prefix: notePrefix(requestContext), cursor })
      : await env.NOTES.list({ prefix: notePrefix(requestContext) });
    const values = await Promise.all(
      listed.keys
        .map(async (entry) => {
          const raw = await env.NOTES.get(entry.name, "text");
          return raw === null ? null : parseStoredNote(raw);
        })
    );

    for (const note of values) {
      if (!note) continue;
      resources.push({
        uri: noteResourceUri(note.id),
        name: `note-${note.id}`,
        title: note.title,
        description: `Stockroom account note: ${note.title}`,
        mimeType: "text/plain"
      });
    }

    cursor = listed.list_complete ? undefined : listed.cursor;
  } while (cursor);

  return { resources };
}

function missingResource(uri: URL): ResourceNotFoundError {
  return new ResourceNotFoundError(uri.href, `Note resource ${uri.href} was not found.`);
}

export function registerNoteResources(
  server: McpServer,
  requestContext?: TrustedMcpContext,
): void {
  server.registerResource(
    "notes",
    new ResourceTemplate(NOTE_RESOURCE_TEMPLATE, {
      list: () => requestContext ? listNoteResources(requestContext) : { resources: [] },
    }),
    {
      title: "Stockroom notes",
      description: "Read-only Stockroom account notes.",
      mimeType: "text/plain"
    },
    async (uri, variables) => {
      if (!requestContext) {
        throw missingResource(uri);
      }
      const parsedId = getNoteInputSchema.safeParse({ id: variables.id });
      if (!parsedId.success) {
        throw missingResource(uri);
      }

      const raw = await env.NOTES.get(noteKey(requestContext, parsedId.data.id), "text");
      const note: Note | null = raw === null ? null : parseStoredNote(raw);
      if (!note) {
        throw missingResource(uri);
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: formatNoteText(note)
          }
        ]
      };
    }
  );
}
