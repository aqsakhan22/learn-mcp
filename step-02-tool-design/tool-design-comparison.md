# Tool design comparison: `create_note` (good) vs `process_data` (bad example)

This compares the active `create_note` tool with the deliberately bad, non-operational `process_data` demo in `src/tools/process-data.bad-example.ts`. The bad example is **not registered** in the server and does not access KV.

| Area | Good: `create_note` | Bad: `process_data` | Effect on model reliability |
| --- | --- | --- | --- |
| **Name** | `create_note` uses the user's words ("create note") and states the action. | `process_data` is vague and could mean anything. | A clear name is a search key; models (and tool search) are far more likely to pick the right tool when the name matches the user's intent. |
| **Description** | Explains when to use it, required/optional fields, defaults, and what it returns (including the ID for later use). | Missing. | The description is prompt text for the model. Without it, the model guesses from the name/schema alone and is more likely to skip or misuse the tool. |
| **Input schema** | Tight Zod schema: required `title` (1–100) and `body` (1–500), `priority` enum with default, `tags` max 10 / 1–32 chars, deduped. | Loose `any`/optional/passthrough fields with no meaningful validation. | Tight schemas reject bad calls early with actionable errors and guide valid calls. Loose schemas let malformed or ambiguous inputs through, causing wrong writes or confusing failures. |
| **Annotations** | `readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false` — accurately signals a non-read, non-destructive, non-idempotent write to local storage. | Missing. | Hosts use annotations to decide caution, confirmation, and retry behavior. Missing/wrong hints hide risk (or create false alarms) and reduce safe automation. |
| **Structured output** | Declares `outputSchema` and returns `structuredContent` (`note` with server-generated `id`/`createdAt`) plus a short human-readable text summary. | No output schema, no `structuredContent`, no useful success contract. | Structured output gives the model/UI reliable fields to reuse (like `id` for `get_note`/`delete_note`). Text-only/undefined output forces parsing and leads to brittle follow-up calls. |

**Why the good version gets called correctly more often:** `create_note` gives the model clear selection signals (name + description), a safe call shape (schema), accurate behavior hints (annotations), and a predictable result (structured output). `process_data` provides almost none of these, so the model has little evidence for when or how to use it.
