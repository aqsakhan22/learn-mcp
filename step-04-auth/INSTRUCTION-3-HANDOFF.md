# Step 04 Instruction 3 Handoff

## Project

Repository: `learn-mcp`

Step: `step-04-auth`

Task: Step 04, Instruction 3 only — create the dedicated Cloudflare D1 database for Better Auth and add its binding.

## Current baseline

Step 04 was copied from the completed Step 03 implementation as an independent project.

The Step 04 project currently has:

- Worker name: `learn-mcp-step-04`
- Compatibility date: `2026-12-18`
- Existing KV binding: `NOTES`
- Existing Step 04 KV namespace ID: `8c2d5ddd953c473b8c294d6082f27463`
- Cloudflare CLI/Vite configuration in `cloudflare.config.ts`
- No Better Auth configuration
- No D1 binding
- No Better Auth schema or migration tables
- No `BETTER_AUTH_SECRET`
- No `.dev.vars`
- No OAuth routes or MCP authentication changes

The Step 04 README must remain unchanged.

## Approved work

Complete only these actions:

1. Create a Cloudflare D1 database named `learn-mcp-step-04-auth`.
2. Verify that the returned database ID belongs to that exact database.
3. Add the D1 binding to `cloudflare.config.ts`.
4. Prepare only the empty migration structure required by Instruction 3.
5. Run the relevant validation commands.

## Explicitly forbidden for this instruction

Do not:

- Generate Better Auth’s schema.
- Install or configure Better Auth.
- Choose or manually create auth tables.
- Create `BETTER_AUTH_SECRET`.
- Create `.dev.vars`.
- Configure OAuth routes.
- Modify MCP authentication behavior.
- Deploy.
- Commit, tag, or push.
- Modify Step 02, Step 03, or the Step 04 README.

## Cloudflare CLI commands

Run these from `step-04-auth/` using the project-local CLI:

```bash
npx --no-install cf d1 list
npx --no-install cf d1 create learn-mcp-step-04-auth
npx --no-install cf d1 list
```

The second `cf d1 list` must show:

- name: `learn-mcp-step-04-auth`
- the exact ID returned by `cf d1 create`

Do not put an unverified ID into the config.

## Expected configuration change

After verification, add a D1 binding alongside `NOTES` in `cloudflare.config.ts`.

Use the verified database ID and the binding name `AUTH_DB`, consistent with the later Step 04 Better Auth work. Do not add Better Auth settings yet.

The resulting shape should be equivalent to:

```ts
AUTH_DB: bindings.d1({
  id: "<verified-d1-database-id>",
}),
```

Keep the existing Worker name, compatibility date, entrypoint, and KV binding unchanged.

## Migration state

Instruction 3 says to apply migrations locally first, but Better Auth’s schema must not be generated until Instruction 4, after the plugin set is chosen.

Therefore, at the end of this instruction:

- The D1 database should exist remotely and be empty.
- No Better Auth migration SQL should exist yet.
- No auth tables should be manually invented.
- No Better Auth schema migration should be applied.
- If the project requires a migration directory scaffold, create only the empty directory/placeholder structure appropriate for the current Cloudflare CLI workflow. Do not add SQL containing auth tables.

## Validation commands

Run from `step-04-auth/` after the config change:

```bash
npm run typecheck
npm run test:typecheck
npm test
npm run build
git diff --check
```

Also inspect the final state:

```bash
git status --short
rg -n "BETTER_AUTH|better-auth|oauth|AUTH_DB|learn-mcp-step-03|step-03" cloudflare.config.ts package.json src test migrations 2>/dev/null || true
```

The search must not reveal Better Auth configuration, OAuth configuration, secrets, or copied Step 03 identifiers. `AUTH_DB` is expected only after the binding is added.

## Previous blocker

The local CLI is available through the project dependency:

```bash
npx --no-install cf --version
```

It reported version `1.0.0`.

However, D1 commands currently fail in this execution environment because the refreshed Cloudflare authentication is not visible to this shell:

```text
No authentication token found.

Please set one of the following:
1. Set the CLOUDFLARE_API_TOKEN environment variable
2. Run 'cf auth login' to authenticate via OAuth
```

The database has not been created, the ID is not known, and the config has not been changed for D1.

## Completion report requirements

When this is completed, report:

- D1 database name
- Verified non-secret database ID
- Binding name
- Files created or changed
- Migration state
- Validation results
- `git status --short`
- Confirmation that no Better Auth schema was generated

