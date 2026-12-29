import { Client } from "pg";

import { loadTargetEnvironment } from "./load-target-environment.js";
import { migrateDatabase } from "./migration-runner.js";

function bindingEnvironmentName(bindingName: string): string {
  return `TENANT_DATABASE_URL_${bindingName.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`;
}

async function main(): Promise<void> {
  await loadTargetEnvironment(process.argv);
  const sharedUrl = process.env.DATABASE_URL;
  if (!sharedUrl) throw new Error("DATABASE_URL is missing from the selected environment.");
  await migrateDatabase(sharedUrl);
  const client = new Client({ connectionString: sharedUrl });
  try {
    await client.connect();
    const result = await client.query<{ database_binding_name: string }>(
      "SELECT DISTINCT database_binding_name FROM public.tenants WHERE tier = $1 ORDER BY database_binding_name",
      ["dedicated"],
    );
    for (const row of result.rows) {
      const environmentName = bindingEnvironmentName(row.database_binding_name);
      const dedicatedUrl = process.env[environmentName];
      if (!dedicatedUrl) throw new Error(`Missing ${environmentName} for a dedicated tenant database.`);
      await migrateDatabase(dedicatedUrl);
    }
  } finally {
    await client.end().catch(() => undefined);
  }
}

await main();
