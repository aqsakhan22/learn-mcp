import { readdir } from "node:fs/promises";

export const MIGRATION_NAME = /^\d{3}_[a-z0-9_-]+\.sql$/i;

export async function findMigrationFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const sqlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".sql"))
    .map((entry) => entry.name);
  const invalidFiles = sqlFiles.filter((name) => !MIGRATION_NAME.test(name));

  if (invalidFiles.length > 0) {
    throw new Error(
      `Invalid SQL migration filename(s): ${invalidFiles.join(", ")}. ` +
      "Expected NNN_name.sql using only letters, numbers, underscores, or hyphens.",
    );
  }

  return sqlFiles.sort();
}
