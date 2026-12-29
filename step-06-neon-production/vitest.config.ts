import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { loadDevelopmentConnectorConnectionString } from "./scripts/local-development.js";

const developmentConnectionString = await loadDevelopmentConnectorConnectionString();
process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING = developmentConnectionString;
const localEnvironment = parse(readFileSync(".dev.vars", "utf8"));
if (localEnvironment.BETTER_AUTH_SECRET) {
  process.env.BETTER_AUTH_SECRET = localEnvironment.BETTER_AUTH_SECRET;
}

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true
    })
  ]
});
