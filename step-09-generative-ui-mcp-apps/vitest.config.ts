import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import {
  loadDevelopmentConnectorConnectionString,
  loadEnterpriseConnectorConnectionString,
} from "./scripts/local-development.js";

process.env.HYPERDRIVE_LOCAL_CONNECTION_STRING = await loadDevelopmentConnectorConnectionString();
process.env.HYPERDRIVE_ENTERPRISE_LOCAL_CONNECTION_STRING = await loadEnterpriseConnectorConnectionString();
export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      remoteBindings: false,
    })
  ]
});
