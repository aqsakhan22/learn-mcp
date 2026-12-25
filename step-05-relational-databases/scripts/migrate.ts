import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Client } from "pg";

import { loadTargetEnvironment } from "./load-target-environment.js";
import { findMigrationFiles } from "./migration-files.js";

const MIGRATIONS_DIR = resolve(process.cwd(), "db/migrations");

async function main(): Promise<void> {
  await loadTargetEnvironment(process.argv);

  // Validate and discover every SQL migration before opening a database connection.
  const entries = await findMigrationFiles(MIGRATIONS_DIR);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is missing from the local environment.");
  }

  const client = new Client({ connectionString });
  client.on("error", (error: Error) => {
    console.error("Migration database client error:", error.message);
  });

  try {
    await client.connect();
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const name of entries) {
      const existing = await client.query<{ name: string }>(
        "SELECT name FROM schema_migrations WHERE name = $1",
        [name],
      );
      if (existing.rowCount !== 0) {
        console.log(`Skipping ${name}; already applied.`);
        continue;
      }

      const sql = await readFile(resolve(MIGRATIONS_DIR, name), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await client.query("COMMIT");
        console.log(`Applied ${name}.`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }

    if (entries.length === 0) {
      console.log("No numbered migrations found; no business schema was changed.");
    }
  } finally {
    await client.end().catch((error: Error) => {
      console.error("Migration database client cleanup error:", error.message);
    });
  }
}

await main();
