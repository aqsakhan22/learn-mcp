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
