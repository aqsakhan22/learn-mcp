Live MCP endpoint: [https://learn-mcp-step-07.aqsakhan-dev.workers.dev/mcp](https://learn-mcp-step-07.aqsakhan-dev.workers.dev/mcp)
Route: On my own
Hours: in class 0 · at home 6.5 · total 6.5
Practice: 1 C, 2 B, 3 D, 4 C, 5 D, 6 D, 7 D, 8 B, 9 C, 10 B, 11 D, 12 C, 13 B, 14 A, 15 A — 14 independently attempted answers correct; Question 10 was reviewed because its answer was revealed before the attempt.

# Step 07: Multi-Tenant MCP Servers and Databases

Worker version: `2c6206ed-5e89-4924-b39e-c3062758a9d5`

## Architecture

Step 07 uses hybrid multi-tenancy. Shared-tier companies use common Neon
tables protected by PostgreSQL row-level security and a transaction-local
tenant context. Enterprise companies use a dedicated Neon database selected by
trusted server-side tenant metadata. The tenant comes from the verified Better
Auth token; tools never accept a company or user ID as model input.

Each request resolves the authenticated company, user, role and tier, checks
current membership, routes through the appropriate Hyperdrive binding and
keeps business queries tenant-scoped. The shared and dedicated Hyperdrive
configurations use restricted connector roles with `NOBYPASSRLS`; caching is
disabled.

## Verification

- Development, shared production and enterprise migrations 001–011 were
  applied and verified; demo data was preserved.
- Shared and dedicated tenant routing passed the development isolation suite,
  including cross-tenant reads and writes, missing-context handling,
  transaction cleanup and planted-bug checks.
- The Enterprise Verification company was created through Better Auth and
  routed to the dedicated database. Its verified test data contains one order,
  three units and total sales of `$51.75`.
- ChatGPT listed both companies, reconnected as Enterprise Verification, read
  settings and accessed the dedicated tenant data. Shared tenant data remained
  unchanged.
- Claude live verification passed. Cross-company access to another company’s
  order was refused, and a non-admin member’s `update_company_settings` call
  returned the expected HTTP 403. Admin settings update and readback passed.
- The dedicated routing bug was fixed by passing both shared and enterprise
  Hyperdrive bindings through `forTenant` for all routed business tools.
  Handler regression coverage and live dedicated-tenant verification passed.
- The deployed unauthenticated `/mcp` endpoint returned HTTP 401 with the
  expected OAuth protected-resource challenge.

## Evidence

- [`screenshots/claude.png`](screenshots/claude.png)
- [`screenshots/claude-cross-tenant-isolation.png`](screenshots/claude-cross-tenant-isolation.png)
- [`screenshots/chatgpt.png`](screenshots/chatgpt.png)
- [`screenshots/chatgpt-cross-tenant-isolation.png`](screenshots/chatgpt-cross-tenant-isolation.png)
- [`screenshots/chatgpt-admin-settings.png`](screenshots/chatgpt-admin-settings.png)
- [`screenshots/chatgpt-member-permission-refused.png`](screenshots/chatgpt-member-permission-refused.png)

## Limitations and security notes

The local Workerd/Vitest runtime supports compatibility dates only through
`2026-12-22`, while this step requires `2026-12-29`. The full Vitest suite was
blocked before test execution and is not claimed as passed. Targeted static,
integration and live checks passed where documented.

The installed Better Auth organization configuration does not enable
`requireEmailVerificationOnInvitation`. With the default opaque invitation
IDs, invitation acceptance requires an authenticated user whose email matches
the invitation, but does not independently require `emailVerified === true`.
Strict mailbox verification would require enabling that option and configuring
an email-verification delivery mechanism.

The local development and Vitest connector environment uses the protected
ignored file `/private/tmp/step07-dev-connector.env`; the enterprise connector
uses `/private/tmp/step07-enterprise-connector.env`. The checker run could not
load the development connector file in its sandbox, so `npm test` was blocked
before test discovery. This is separate from the Workerd compatibility limit
above.

The checker’s live probe also failed its local Python CA-certificate
validation. It did not disable TLS or send credentials; the previously
performed manual curl verification with normal TLS reached the deployed server
and received the expected HTTP 401 OAuth challenge.

Reviewed checker security findings were non-secret false positives: the
`NOBYPASSRLS` migration attribute was mistaken for a BYPASSRLS grant, the
`userId` field is output-only in `list_company_members`, and the Vitest secret
assignment loads an ignored local value at runtime rather than containing a
literal secret. No credential values or connection strings are included in
tracked Step 07 documentation or source.

## Reflection

- What I learned: I learned how hybrid multi-tenancy works, how the MCP server uses tenant routing to connect to shared or dedicated databases, and how admins and members have different permissions within the same company.

- What was hard, and how I got past it: I found OAuth company switching, member invitation acceptance and dedicated database routing difficult. With guidance and Codex debugging, I understood the problems, fixed the missing database binding and successfully verified the results in ChatGPT and Claude.

- What I will learn next on my own: I want to improve my understanding of OAuth, authentication, tenant isolation and security testing so I can independently debug and build secure multi-tenant MCP servers.
