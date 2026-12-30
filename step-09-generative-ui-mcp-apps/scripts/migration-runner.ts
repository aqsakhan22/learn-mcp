import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Client } from "pg";

import { findMigrationFiles } from "./migration-files.js";

const MIGRATIONS_DIR = resolve(process.cwd(), "db/migrations");

export async function migrateDatabase(connectionString: string): Promise<void> {
  if (!connectionString) throw new Error("A database connection is required.");
  const entries = await findMigrationFiles(MIGRATIONS_DIR);
  const client = new Client({ connectionString });
  client.on("error", () => console.error("Migration database client error."));
  try {
    await client.connect();
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    for (const name of entries) {
      const existing = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
      if (existing.rowCount !== 0) continue;
      const sql = await readFile(resolve(MIGRATIONS_DIR, name), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.end().catch(() => undefined);
  }
}
