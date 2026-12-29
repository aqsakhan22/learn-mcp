import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import {
  loadDevelopmentConnectorConnectionString,
  loadEnterpriseConnectorConnectionString,
} from "./scripts/local-development.js";

const developmentConnectionString = await loadDevelopmentConnectorConnectionString();
const enterpriseConnectionString = await loadEnterpriseConnectorConnectionString();
process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING = developmentConnectionString;
process.env.HYPERDRIVE_ENTERPRISE_LOCAL_CONNECTION_STRING = enterpriseConnectionString;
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
