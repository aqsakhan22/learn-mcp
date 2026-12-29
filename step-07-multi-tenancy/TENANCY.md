# Stockroom tenancy decision

## Decision

Stockroom will use a hybrid model:

- **Pool (shared tables with RLS)** is the default for small and medium
  companies. Every business row has `org_id`; PostgreSQL RLS is enabled and
  forced, and each transaction receives its tenant ID through the trusted
  tenant helper.
- **Silo (a dedicated Neon database)** is the enterprise tier for customers
  that require stronger physical isolation, compliance separation, or more
  predictable performance. The same numbered migrations apply to the shared
  database and every dedicated database.
- **Bridge (schema per tenant)** is not selected. It improves namespace
  separation but still shares a database, complicates migrations and object
  management, and does not provide the operational boundary needed by the
  enterprise tier.

This is a hybrid architecture: the tenant router chooses Pool or Silo from a
trusted tenant record, while tools use one database interface and never know
which tier was selected. No tenant ID is accepted from model or tool input.

## Isolation-model comparison

| Model | Isolation | Cost | Migrations | Noisy neighbours | Backups and compliance |
| --- | --- | --- | --- | --- | --- |
| Pool: shared tables + RLS | Strong when RLS, tenant context and query scoping are correct; one missed path remains a risk | Lowest; one database and connection pool | One migration stream; simplest default | Tenants share compute and storage, so limits may be needed | Shared backups and retention; weaker physical separation |
| Bridge: schema per tenant | Namespace separation inside one database; still shares the database boundary | Medium operational cost | Every schema must be migrated and monitored | Still shares database resources | Shared backup/restore boundary; more separation than Pool but less than Silo |
| Silo: database per tenant | Strongest database boundary and independent credentials | Highest; database, connection and operational overhead per tenant | Migrations must be coordinated across databases | Strongest noisy-neighbour isolation | Independent backup, restore and compliance controls |

Pool is appropriate for most companies because it is economical and scales the
common path. Silo is reserved for enterprise requirements that justify the
additional operational and cost burden. Bridge remains a possible future
option, but it is not part of this implementation.

## Tenant context and authority

At the beginning of every request, a tenant module will derive:

```ts
{ orgId, userId, role, tier }
```

`orgId` and `userId` come only from the verified Better Auth/MCP token. The
membership table is checked on every request, so removal or demotion takes
effect on the next call. The current role is read from that membership check;
it is never trusted from a token alone for authorization decisions. The tier
comes from the trusted tenant registry, not from model input.

The tenant context is created once and passed internally to every handler. No
tool, resource or prompt accepts `org_id`, `user_id`, a database name, a tier,
or a company switch as an argument. A user who belongs to multiple companies
must reconnect and choose another company; there is no switch-company tool.

The tenant router is the only component that selects a database. For Pool it
uses the shared Hyperdrive connection and sets `app.tenant_id` for one
transaction. For Silo it uses the company's dedicated Hyperdrive connection,
while retaining the same tenant-aware interface and migrations. Every business
query still uses explicit tenant-aware joins and parameters.

## Company-data touchpoints

| Touchpoint | Tenant plan |
| --- | --- |
| Business tools | Resolve context once, route through the tenant router, use the same transaction client, and apply RLS plus explicit `org_id` predicates. Writes use the trusted context and never model-supplied identity. |
| Resources | Any resource URI is validated against the authenticated tenant context. A guessed identifier or URI from another company returns the same not-found result as a missing resource. Resource results are private and never shared across tenants. |
| Prompts | Prompt selection and generated messages use the request tenant context. Prompts never accept or embed a caller-supplied company or user ID. |
| Workers KV | Every key starts with `org:<orgId>:` using `tenantKey(ctx, ...)`; settings and future per-company state cannot use a global key. Cache reads and writes are private to the tenant. |
| Logs | Structured log fields carry the tenant ID only when needed for operations, together with a request ID. Logs must not contain credentials, tokens, SQL parameters or business rows. Any cached or caller-dependent result is private. |
| Background work | Future queue messages, Workflow runs, tasks and events carry a `TenantEnvelope` containing `orgId`, `userId` and `requestId`. The handler rechecks membership and role before consequential work. |
| Durable Objects | Future object names are generated with `tenantObjectName(ctx)` so state cannot collide across companies. |
| Authentication and SSO | Better Auth organizations and memberships remain the authority for company membership. An optional company SSO connection is linked to that organization; it does not let a model choose a tenant. |

## Security boundaries

RLS protects rows in the shared database, but it is not the only boundary:

- The connector role must remain `NOBYPASSRLS`, without unsafe memberships or
  schema privileges.
- Every pooled connection must receive tenant context inside a transaction;
  context must not survive into another request.
- The tenant router, explicit predicates, cache keys, resource lookups, logs
  and background envelopes must all carry the same trusted company.
- Dedicated-database routing is an isolation boundary, not permission to skip
  authentication or membership checks.
- Database constraints protect relationships but do not independently prevent
  an unauthorized read; authorization and tenant context are still required.

Company invitations and removals will use Better Auth's organization plugin.
The server sends no email. An invitation may be accepted only by a signed-in
user whose verified email matches the invitation. The connector OAuth token is
not treated as a browser session for organization-plugin endpoints.

## Optional company SSO (Prompt 6)

Company SSO is optional and was not provisioned for this step. No identity
provider, paid SSO service, client secret or remote authentication resource was
created. The mandatory learning and design evidence is recorded here so the
feature can be configured safely when an enterprise customer supplies an
OIDC provider.

When enabled, Better Auth's SSO plugin links one customer's OIDC provider to
that customer's Better Auth organization. The provider proves the person's
identity; the existing organization membership remains the authority for
whether the person belongs to the company and which role they have. A
successful SSO sign-in therefore resolves the user, verifies the provider
issuer and audience, requires the verified email and organization membership,
then creates the same trusted tenant context used by MCP requests. A provider
claim or email domain never lets the model select an `orgId`, bypass an
invitation, or promote a member. New staff enter with the member role unless
an existing organization-admin workflow grants a different role.

This differs from Step 04: Step 04 established Better Auth as the shared
OAuth/MCP authorization server and introduced SSO as a general sign-in
capability. Prompt 6 adds the tenant-specific mapping: each enterprise
organization owns its provider connection and its membership boundary. A user
who belongs to two organizations must choose the intended organization during
the browser sign-in/reconnect flow; the resulting token speaks for one
organization, and there is no model-facing company-switch tool.

Before enabling this for a real customer, the required review is: read the
[Better Auth SSO plugin documentation](https://better-auth.com/docs/plugins/sso),
record the issuer, client ID, redirect URI, audience and verified-email policy
without storing secrets in the repository, test the organization mapping with
one member and one non-member, confirm demotion/removal on the next request,
and verify that a two-organization user cannot carry one organization's token
into the other. Provider secrets must be supplied through the approved secret
store only. Until a customer supplies an IdP and approves that configuration,
the existing Better Auth organization flow is the supported path.

## Prompt 7 isolation evidence

`test/tenancy/whole-server-isolation.test.ts` is the whole-server contract
suite. It checks every registered tool schema for forbidden company/user
selectors, confirms that this server exposes no unscoped resources or prompts,
rejects guessed order IDs and company switches, proves tenant-scoped KV keys,
requires current membership after removal, refuses all admin tools for a
member, and checks explicit `org_id` predicates in every reviewed query. The
existing integration runner also exercises RLS with a removed `WHERE` clause,
missing tenant context, cross-tenant writes, business tools, order creation,
and rollback cleanup.

The development integration run passed with two temporary companies: one
shared and one routed to the existing dedicated enterprise database. It
verified the connector reached the expected branch for each route, set the
transaction-local tenant, blocked cross-tenant reads and writes, enforced
membership removal, caught the planted RLS/query gaps, and rolled back all
fixtures. The `npm test` suite could not execute its Vitest files because the
installed Workerd supports only through compatibility date `2026-12-22`, while
Step 07 must retain `2026-12-29`; this is recorded as blocked, not passed.

Prompt 2 records the architecture, Prompts 3–6 implement the tenant context,
router, company tools and optional SSO design, and Prompt 7 records the
whole-server isolation evidence. Prompt 8 is not started.
