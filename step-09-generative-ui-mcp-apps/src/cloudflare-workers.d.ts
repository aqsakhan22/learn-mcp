declare module "cloudflare:workers" {
  // Module-scope Worker bindings. Populated by the Cloudflare runtime and the
  // Vitest Cloudflare plugin during tests.
  export const env: Env;
}
