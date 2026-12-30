# Checker report: step check of step-07-multi-tenancy

Made by the work-checker skill (scripts/check.py). No AI: the same files always give the same report. Saved unedited; to change it, run the check again.

**Read:** `step-07-multi-tenancy/README.md` (its Submission checklist); the files in `step-07-multi-tenancy`; git (tracked files, tags, changes); `npm run typecheck`, `npm test` and the architecture check; the live /mcp URL, called without signing in

## Exceptions to look into (7)

- [ ] Secrets: looks like a Postgres connection string with a password: if it is real and was ever committed, rotate it, then remove it
- [ ] Secrets: looks like a secret assigned in code or config: if it is real and was ever committed, rotate it, then remove it
- [ ] The bootcamp's stack and tenancy rules (AGENTS.md): a schema has an ID field that may let the caller choose the company or user: `step-07-multi-tenancy/src/tools/list-company-members.ts` line 10 (`userId`) (fine only if it isn't a tool's input)
- [ ] The bootcamp's stack and tenancy rules (AGENTS.md): a migration grants BYPASSRLS
- [ ] The bootcamp's stack and tenancy rules (AGENTS.md): 5 files import the driver: `step-07-multi-tenancy/src/business-queries.ts`, `step-07-multi-tenancy/src/company-settings.ts`, `step-07-multi-tenancy/src/db.ts`, `step-07-multi-tenancy/src/design-comparison.ts`, `step-07-multi-tenancy/src/order-queries.ts`
- [ ] Typecheck, tests and architecture (--run): `npm test` exited with code 1. What it said: failed to load config from /Users/aqsakhan/Desktop/Development/agentic_ai_course/bootcamp/learn-mcp/step-07-multi-tenancy/vitest.config.ts | ⎯⎯⎯⎯⎯⎯⎯ Startup Error ⎯⎯⎯⎯⎯⎯⎯⎯ | Error: ENOENT: no such file or directory, open '/private/tmp/step07-dev-connector.env'
- [ ] The live server (--live): it couldn't be reached (URLError: <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: unable to get local issuer certificate (_ssl.c:1147)>): is it deployed, and is the URL in NOTES.md right? (If the computer running the check has no network access, this line says nothing about the server.)

## What the code checked

**Files the step asks for**

| Check | Result |
| --- | --- |
| `package.json` | yes |
| `cloudflare.config.ts` | yes |
| `tsconfig.json` | yes |
| `NOTES.md` | yes |
| `claude.png` | yes |
| `chatgpt.png` | yes |
| `.dev.vars.example` | yes |
| `TENANCY.md` | yes |

**NOTES.md**

| Check | Result |
| --- | --- |
| NOTES.md starts with the live /mcp URL | yes |
| The URL is this step's Worker | yes |
| A Route line (one route kept) | yes |
| An Hours line with your hours | yes |
| Practice answers line (`Practice: 1 B, 2 D, …`) | yes |
| Reflection: what you learned | yes |
| Reflection: what was hard and how you got past it | yes |
| Reflection: what you will learn next on your own | yes |

**Git**

| Check | Result |
| --- | --- |
| `.dev.vars` (local secrets) is not committed | yes |
| `.env` is not committed | yes |
| `node_modules/` is not committed | yes |
| `.wrangler/` is not committed | yes |
| `.cloudflare/` is not committed | yes |
| `dist/` (build output) is not committed | yes |
| A lockfile is committed | yes |
| Tag step-07-done | not checked: not tagged yet: tag the commit in GitHub Desktop once the step is finished |
| Everything is committed | not checked: 11 changed or new file(s) not committed yet (review them in GitHub Desktop) |

**Secrets**

| Check | Result |
| --- | --- |
| `step-07-multi-tenancy/.dev.vars` line 1 | **no**: looks like a Postgres connection string with a password: if it is real and was ever committed, rotate it, then remove it |
| `step-07-multi-tenancy/vitest.config.ts` line 16 | **no**: looks like a secret assigned in code or config: if it is real and was ever committed, rotate it, then remove it |

**The bootcamp's stack and tenancy rules (AGENTS.md)**

| Check | Result |
| --- | --- |
| No wrangler config: the step is configured in cloudflare.config.ts | yes |
| No wrangler dependency | yes |
| compatibilityDate is set in cloudflare.config.ts | yes |
| No nodejs_compat flag (on by default from 2026-08-04) | yes |
| The Worker is named learn-mcp-step-07 | yes |
| No earlier step's name left in the config | yes |
| MCP SDK v2 (@modelcontextprotocol/server), not v1 | yes |
| No deprecated McpAgent class | yes |
| The server uses createMcpHandler | yes |
| Zod 4 is a dependency | yes |
| Input schemas are wrapped in z.object(...) | yes |
| package.json has a `dev` script | yes |
| package.json has a `deploy` script | yes |
| package.json has a `typecheck` script | yes |
| package.json has a `test` script | yes |
| The deploy script uses cf, not wrangler | yes |
| No data kept in the Worker's memory between requests | yes |
| No tool input takes a company or user ID | **no**: a schema has an ID field that may let the caller choose the company or user: `step-07-multi-tenancy/src/tools/list-company-members.ts` line 10 (`userId`) (fine only if it isn't a tool's input) |
| Migrations force row-level security | yes |
| No role is given BYPASSRLS | **no**: a migration grants BYPASSRLS |
| The company is set per transaction with set_config | yes |
| Only a small tenant/data module imports the database driver | **no**: 5 files import the driver: `step-07-multi-tenancy/src/business-queries.ts`, `step-07-multi-tenancy/src/company-settings.ts`, `step-07-multi-tenancy/src/db.ts`, `step-07-multi-tenancy/src/design-comparison.ts`, `step-07-multi-tenancy/src/order-queries.ts` |
| A cross-tenant test suite is in the step | yes |

**Typecheck, tests and architecture (--run)**

| Check | Result |
| --- | --- |
| `npm run typecheck` passes | yes |
| `npm test` passes | **no**: `npm test` exited with code 1. What it said: failed to load config from /Users/aqsakhan/Desktop/Development/agentic_ai_course/bootcamp/learn-mcp/step-07-multi-tenancy/vitest.config.ts | ⎯⎯⎯⎯⎯⎯⎯ Startup Error ⎯⎯⎯⎯⎯⎯⎯⎯ | Error: ENOENT: no such file or directory, open '/private/tmp/step07-dev-connector.env' |

**The live server (--live)**

| Check | Result |
| --- | --- |
| The live server answers at `https://learn-mcp-step-07.aqsakhan-dev.workers.dev/mcp` | **no**: it couldn't be reached (URLError: <urlopen error [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: unable to get local issuer certificate (_ssl.c:1147)>): is it deployed, and is the URL in NOTES.md right? (If the computer running the check has no network access, this line says nothing about the server.) |

**Saved checker reports**

| Check | Result |
| --- | --- |
| `step-07-multi-tenancy/step-check.md` is unedited | yes |


Seal (lets `stepcheck` confirm this report is unedited): c4eaa7bbc0244862
