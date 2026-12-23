import { z } from "zod";

import type { TrustedMcpContext } from "./mcp-auth.js";

export const NOTE_ID_MAX_LENGTH = 100;
export const NOTE_TITLE_MAX_LENGTH = 100;
export const NOTE_BODY_MAX_LENGTH = 500;
export const NOTE_TAG_MAX_LENGTH = 32;
export const NOTE_TAGS_MAX_COUNT = 10;
export const LIST_NOTES_DEFAULT_LIMIT = 20;
export const LIST_NOTES_MAX_LIMIT = 50;

export const notePrioritySchema = z
  .enum(["low", "medium", "high"])
  .describe("Note priority. One of: low, medium, high.");

export type NotePriority = z.infer<typeof notePrioritySchema>;

const noteIdSchema = z
  .string()
  .trim()
  .min(1, "Note ID must not be empty.")
  .max(NOTE_ID_MAX_LENGTH, `Note ID must be ${NOTE_ID_MAX_LENGTH} characters or fewer.`)
  .uuid("Note ID must be a valid UUID.")
  .describe("The unique ID of the note (UUID).");

const noteTitleSchema = z
  .string()
  .trim()
  .min(1, "Title must not be empty.")
  .max(
    NOTE_TITLE_MAX_LENGTH,
    `Title must be ${NOTE_TITLE_MAX_LENGTH} characters or fewer.`
  )
  .describe(
    `The note title. Required. 1-${NOTE_TITLE_MAX_LENGTH} characters after trimming.`
  );

const noteBodySchema = z
  .string()
  .trim()
  .min(1, "Body must not be empty.")
  .max(
    NOTE_BODY_MAX_LENGTH,
    `Body must be ${NOTE_BODY_MAX_LENGTH} characters or fewer.`
  )
  .describe(
    `The note body. Required. 1-${NOTE_BODY_MAX_LENGTH} characters after trimming.`
  );

export const noteTagSchema = z
  .string()
  .trim()
  .min(1, "Each tag must not be empty.")
  .max(
    NOTE_TAG_MAX_LENGTH,
    `Each tag must be ${NOTE_TAG_MAX_LENGTH} characters or fewer.`
  )
  .describe(`A tag label (1-${NOTE_TAG_MAX_LENGTH} characters after trimming).`);

const noteTagsSchema = z
  .array(noteTagSchema)
  .max(NOTE_TAGS_MAX_COUNT, `At most ${NOTE_TAGS_MAX_COUNT} tags are allowed.`)
  .describe(
    `Optional tags for the note. Maximum ${NOTE_TAGS_MAX_COUNT} tags, each 1-${NOTE_TAG_MAX_LENGTH} characters. Duplicates are removed.`
  );

export const createNoteInputSchema = z.object({
  title: noteTitleSchema,
  body: noteBodySchema,
  priority: notePrioritySchema
    .optional()
    .default("medium")
    .describe("Optional priority. Defaults to medium when omitted."),
  tags: noteTagsSchema
    .optional()
    .default([])
    .describe("Optional tags. Defaults to an empty list when omitted.")
});

export const getNoteInputSchema = z.object({
  id: noteIdSchema.describe("The ID of the note to retrieve.")
});

export const deleteNoteInputSchema = z.object({
  id: noteIdSchema.describe("The ID of the note to delete.")
});

export const listNotesInputSchema = z.object({
  limit: z
    .number()
    .int("Limit must be a whole number.")
    .min(1, "Limit must be at least 1.")
    .max(LIST_NOTES_MAX_LIMIT, `Limit must be ${LIST_NOTES_MAX_LIMIT} or fewer.`)
    .optional()
    .default(LIST_NOTES_DEFAULT_LIMIT)
    .describe(
      `Maximum number of notes to return. Defaults to ${LIST_NOTES_DEFAULT_LIMIT}, maximum ${LIST_NOTES_MAX_LIMIT}.`
    ),
  cursor: z
    .string()
    .refine((value) => value.trim().length > 0, "Cursor must not be empty when provided.")
    .optional()
    .describe(
      "Optional pagination cursor returned by a previous list_notes call. Omit to start from the first page."
    )
});

export const noteSchema = z.object({
  id: z.string().describe("The unique note ID (UUID)."),
  title: z.string().describe("The note title."),
  body: z.string().describe("The note body."),
  priority: notePrioritySchema.describe("The note priority."),
  tags: z.array(z.string()).describe("The note tags."),
  createdAt: z.string().describe("When the note was created (ISO 8601 UTC).")
});

export type Note = z.infer<typeof noteSchema>;

export const createNoteOutputSchema = z.object({
  note: noteSchema
});

export const getNoteOutputSchema = z.object({
  note: noteSchema
});

export const deleteNoteOutputSchema = z.object({
  deletedId: z.string().describe("The ID of the deleted note."),
  deleted: z.literal(true).describe("Confirms the note was deleted.")
});

export const noteSummarySchema = z.object({
  id: z.string().describe("The unique note ID (UUID)."),
  title: z.string().describe("The note title."),
  priority: notePrioritySchema.describe("The note priority."),
  tags: z.array(z.string()).describe("The note tags."),
  createdAt: z.string().describe("When the note was created (ISO 8601 UTC).")
});

export type NoteSummary = z.infer<typeof noteSummarySchema>;

export const listNotesOutputSchema = z.object({
  notes: z.array(noteSummarySchema).describe("Note summaries in KV key order."),
  nextCursor: z
    .string()
    .nullable()
    .describe("Cursor for the next page, or null when there are no more notes."),
  hasMore: z.boolean().describe("Whether more notes are available after this page.")
});

export function notePrefix(context: Pick<TrustedMcpContext, "companyId" | "userId">): string {
  return `org:${context.companyId}:user:${context.userId}:note:`;
}

export function noteKey(
  context: Pick<TrustedMcpContext, "companyId" | "userId">,
  id: string,
): string {
  return `${notePrefix(context)}${id}`;
}

export function isNoteKey(
  key: string,
  context: Pick<TrustedMcpContext, "companyId" | "userId">,
): boolean {
  return key.startsWith(notePrefix(context));
}

export function toNoteSummary(note: Note): NoteSummary {
  return {
    id: note.id,
    title: note.title,
    priority: note.priority,
    tags: note.tags,
    createdAt: note.createdAt
  };
}

export function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    if (!seen.has(tag)) {
      seen.add(tag);
      result.push(tag);
    }
  }
  return result;
}

export function parseStoredNote(value: string): Note | null {
  try {
    const parsed: unknown = JSON.parse(value);
    const result = noteSchema.safeParse(parsed);
    if (!result.success) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

export function formatNoteSummaryLine(note: NoteSummary): string {
  const tagLabel = note.tags.length > 0 ? ` [${note.tags.join(", ")}]` : "";
  return `- ${note.title} (id: ${note.id}, priority: ${note.priority}, created: ${note.createdAt})${tagLabel}`;
}

export function formatNoteText(note: Note): string {
  const tagsLine = note.tags.length > 0 ? note.tags.join(", ") : "(none)";
  return [
    `Title: ${note.title}`,
    `ID: ${note.id}`,
    `Priority: ${note.priority}`,
    `Tags: ${tagsLine}`,
    `Created: ${note.createdAt}`,
    "",
    note.body
  ].join("\n");
}
