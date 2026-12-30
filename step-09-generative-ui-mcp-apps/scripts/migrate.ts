import { loadTargetEnvironment } from "./load-target-environment.js";
import { migrateDatabase } from "./migration-runner.js";

async function main(): Promise<void> {
  await loadTargetEnvironment(process.argv);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is missing from the local environment.");
  }

  await migrateDatabase(connectionString);
}

await main();
