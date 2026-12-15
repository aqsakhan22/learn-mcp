https://learn-mcp-step-02.aqsakhan-dev.workers.dev/mcp

## Definition of Done

Stockroom's notes MCP server provides four working tools (`create_note`, `list_notes`, `get_note`, and `delete_note`) with clear descriptions, precise Zod schemas, structured outputs, recoverable errors, and appropriate annotations to support human supervision. All notes are stored in persistent Cloudflare Workers KV storage. Good and bad tool designs are compared, automated tests pass, and the server is independently deployed to Cloudflare Workers with correct tool selection verified in both Claude and ChatGPT.

## Summary

- **Four notes tools:** `create_note` (creates a note with server-generated `id`/`createdAt`, optional `priority` and deduped `tags`), `list_notes` (cursor-paginated note summaries in KV key order with `nextCursor`/`hasMore`), `get_note` (fetches one note by UUID), `delete_note` (deletes by UUID with recoverable missing-note handling).
- **Cloudflare CLI and Vite migration:** Step 02 uses the Cloudflare CLI (`cf`) scripts and the Cloudflare Vite plugin build configuration (`cf dev/build/deploy`, `cf workers types`) instead of the older Wrangler-only setup.
- **Persistent KV storage and stateless architecture:** Notes are stored in the `NOTES` Workers KV binding (`learn-mcp-step-02-notes`), not in Worker memory. The MCP server is created per request via `createMcpHandler(createServer)`, so no request state is kept at module scope.
- **Structured outputs, annotations, and recoverable errors:** Every tool returns structured content with a short human-readable text summary, declares MCP annotations (`readOnlyHint`/`destructiveHint`/`idempotentHint`/`openWorldHint` as appropriate), validates inputs with strict Zod schemas, and returns clear, actionable `isError` responses (no opaque throws) for invalid input, missing notes, and storage/cursor failures.
- **Bad vs. good tool design comparison:** `tool-design-comparison.md` compares the active `create_note` tool with a deliberately bad, non-operational `process_data` demo (`src/tools/process-data.bad-example.ts`, not registered). The comparison covers naming, descriptions, input schemas, annotations, and structured outputs, and explains why `create_note` is selected more reliably.

## Validation and Deployment

- **Automated validation:** 20 automated tests passed (`npm test`, 1 file / 20 tests). Both TypeScript checks passed (`npm run typecheck`, `npm run test:typecheck`). Production build passed (`npm run build`).
- **Deployment:** Successful deployment to Cloudflare Workers (`learn-mcp-step-02`) using a restricted API token after OAuth returned 403.
- **Live MCP Inspector testing:** Live MCP Inspector CRUD, pagination, and missing-note testing completed against the deployed `/mcp` endpoint.
- **Claude and ChatGPT testing evidence:** Screenshot files present in this step folder: `claude.png`, `claude-list.png`, `claude-get.png`, `claude-pagination.png`, `claude-delete.png`, `chatgpt.png`, `chatgpt-list.png`, `chatgpt-get.png`, `chatgpt-pagination.png`, `chatgpt-delete.png`. (Filenames verified; results are documented by the captured screenshots.)

## Known Limitations

- No authentication.
- No tenant isolation.
- Workers KV is eventually consistent (a recent write may take time to appear in other locations).

## Practice

Practice: 1 B, 2 A, 3 B, 4 B, 5 A, 6 B, 7 D, 8 A, 9 C, 10 C, 11 D, 12 C, 13 A, 14 C, 15 B.

Original practice score: 10/15 (66.67%).
Reassessment score: 4/5 (80%).
Revision area: defining precise requirements and approving plans before implementation.

## Reflection

**What I learned:** I learned about MCP tool design, Zod validation, annotations, and structured outputs. I also learned how to design tools with clear descriptions and precise input schemas, and how persistent KV storage works.

**What was hard and how I got past it:** I faced challenges with OpenCode's mistakes, TypeScript errors, and Cloudflare's 403 deployment issue. Since I had limited knowledge of Cloudflare integration, I followed step-by-step guidance, learned the basic deployment process, and resolved the deployment issue using a restricted API token.

**What I will learn next on my own:** I want to learn how to create MCP tools using TypeScript and deploy them to Cloudflare independently. I also want to improve my understanding of MCP resources, prompts, and the agentic coding workflow.
