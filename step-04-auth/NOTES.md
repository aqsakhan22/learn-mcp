# Step 04 notes

## Instruction 4: local Better Auth migration

The lab requested `npx auth generate`, but the command failed with the confirmed
Cloudflare D1/CLI incompatibility: `TypeError: adapter.createSchema(...).then
is not a function`. Better Auth's documented programmatic D1 migration API,
`getMigrations(auth.options)`, was used instead while running the Worker locally.

The migration ran against local D1 only. It created these tables:

`account`, `invitation`, `jwks`, `member`, `oauthAccessToken`, `oauthClient`,
`oauthClientAssertion`, `oauthClientResource`, `oauthConsent`,
`oauthRefreshToken`, `oauthResource`, `organization`, `session`, `user`, and
`verification`.

The temporary development-only migration route was removed immediately after
the successful local migration. The remote D1 database was not touched.

## Instruction 8 — Security Review

- Token validation: MCP requests use `requireMcpAuth`; trusted `userId` and `companyId` come from verified token claims, and the current role is re-checked from D1 on every request.
- Redirect URIs: custom consent UI does not construct arbitrary client callback URLs; OAuth consent/redirect handling is delegated to Better Auth.
- Secret handling: `BETTER_AUTH_SECRET` is stored as a Cloudflare secret and no secret value is committed to source control.
- CORS: no custom permissive CORS headers were added.
- CIMD metadata fetcher hardened:
  - HTTPS only
  - `chatgpt.com` allowlist
  - rejects redirects: 301, 302, 303, 307, 308
  - allows 304 Not Modified
  - 5-second timeout
  - 5 KB response-size limit, including responses without `Content-Length`
- Verification: typecheck passed and 43 tests passed.

