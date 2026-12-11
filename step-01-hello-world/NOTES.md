https://learn-mcp-step-01.aqsakhan-dev.workers.dev/mcp

# Step 01 — Hello World: Notes

## Project objective
Build the smallest useful **remote MCP server** in TypeScript, deploy it to Cloudflare Workers over Streamable HTTP, and prove it works end to end from Claude and ChatGPT. This is the foundation every later step builds on.

**Done when:** Both `greet` and `get_time` tools work correctly, the MCP server is successfully deployed on Cloudflare Workers, all automated tests pass, and both Claude and ChatGPT can successfully call the deployed server's tools.

## Stockroom's requirements
Stockroom, our fictional client, wants proof that its customers can reach a server we control from both Claude and ChatGPT before it invests in anything bigger. The proof is a live `/mcp` URL with two working tools, `greet` and `get_time`.

## Stateless MCP architecture
The MCP handler is created **once at module level**, but it holds no request data. For every request it calls a factory that builds a **fresh `McpServer`** and registers the tools for that one request. Nothing about a user or a call is stored in module scope. Under the MCP `2026-07-28` spec there are no sessions and no `initialize` handshake, so any copy of the Worker can answer any request — like an ordinary web service behind a load balancer. Anything that must survive between calls belongs in a store (KV, D1, Neon, or a Durable Object), never in memory.

## The tools
- **`greet`** — takes a required `name` (1–100 characters) and returns a friendly personalized greeting.
- **`get_time`** — takes an optional IANA `timezone` (up to 64 characters) and returns the current time, the timezone used, and an ISO-8601 UTC timestamp. It defaults to `UTC` when the timezone is omitted.

Both tools have clear descriptions, Zod input/output schemas, correct annotations, and return a short text summary plus structured content.

## Install and run locally
From inside `step-01-hello-world/`:

```bash
npm ci
npm run dev
```

`npm run dev` (Wrangler) starts the Worker locally and prints its URL, usually `http://localhost:8787`. The MCP endpoint is at `/mcp`.

## Connect through MCP Inspector
1. Run `npm run dev` and note the local URL Wrangler prints.
2. Start the Inspector with `npx @modelcontextprotocol/inspector`.
3. Point it at the local endpoint (for example `http://localhost:8787/mcp`).
4. List the tools, then call `greet` and `get_time` to see the responses.

## Automated tests and TypeScript checks
```bash
npm test              # runs the Vitest suite
npm run typecheck     # wrangler types && tsc
npm run test:typecheck # tsc on the test config
```

## Deploy with Wrangler
```bash
npx wrangler login
npm run deploy
```

After deploying, the public MCP URL is the one at the top of this file:
`https://learn-mcp-step-01.aqsakhan-dev.workers.dev/mcp`

## Input validation and error handling improvements
- `greet.name` now has `.trim().min(1).max(100)`, so empty, whitespace-only, and oversized names are rejected before the tool runs.
- `get_time.timezone` now has `.max(64)` to block oversized input.
- An invalid IANA timezone returns a **fixed, helpful error message** (`isError: true`) that neither echoes the invalid input nor exposes internal `RangeError` text.

## Limitations of concurrency testing
The 20-call concurrency test sends simultaneous `greet` calls with different names and checks that each reply contains its own name. It is a good smoke test for correct per-call responses, but because `greet` stores no per-request state, it does **not** by itself prove isolation. The real guarantee is the architecture: the handler is shared, but a fresh server is built per request.

## Security limitations (intentionally unauthenticated)
This step has **no authentication** on purpose. Anyone who knows the public `/mcp` URL can call `greet` and `get_time`. That is acceptable for a hello-world proof, but not for real client data. Authentication (Better Auth + D1) arrives in step 4, and broader hardening in step 16. Do not put private data behind this server.

## Development tools used
- **OpenCode** — AI coding agent used to build and review the step.
- **ChatGPT** — second client for testing the MCP server.
- **Claude Free** — primary client for connecting and calling tools.
- **VS Code** — code editor.
- **Git CLI** — version control.

## Confirmed results
- ✅ All 12 automated tests passed.
- ✅ Both TypeScript checks passed (`npm run typecheck` and `npm run test:typecheck`).
- ✅ Cloudflare redeployment succeeded.
- ✅ All four post-deployment MCP Inspector smoke tests passed (confirmed by the learner).
- ✅ Claude and ChatGPT tool calls passed after redeployment (confirmed by the learner).
- ✅ `claude.png` and `chatgpt.png` are present in this folder.

## Practice question answers
Practice: 1 B, 2 C, 3 A, 4 A, 5 A, 6 B, 7 B, 8 C, 9 B, 10 C, 11 D, 12 C, 13 C, 14 A, 15 D

## Reflections
1. **What I learned:** I learned about MCP concepts, how to run an MCP server locally, and how to configure and deploy it on Cloudflare Workers. I also learned how to use an AI coding agent for implementation and automated testing through structured prompts.

2. **What was hard and how I got past it:** Initially, I had no idea how to deploy a server on Cloudflare. I overcame this difficulty by learning the basic concepts and following the practical deployment instructions step by step.

3. **What I will learn next on my own:** I want to deepen my understanding of MCP, its practical use cases, how to build an MCP server from scratch, and how to deploy it on different cloud platforms.
