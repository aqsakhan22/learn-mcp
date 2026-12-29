import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { findMigrationFiles } from "../scripts/migration-files.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

describe("SQL migration filename discovery", () => {
  it("discovers 001_create_flat_sales.sql and supports underscores and hyphens", async () => {
    const directory = await mkdtemp(join(tmpdir(), "step05-migrations-"));
    temporaryDirectories.push(directory);
    await writeFile(join(directory, "001_create_flat_sales.sql"), "-- test");
    await writeFile(join(directory, "002_add-order-lines.sql"), "-- test");
    await writeFile(join(directory, "README.md"), "not a migration");

    await expect(findMigrationFiles(directory)).resolves.toEqual([
      "001_create_flat_sales.sql",
      "002_add-order-lines.sql",
    ]);
  });

  it("rejects incorrectly named SQL files with a clear error", async () => {
    const directory = await mkdtemp(join(tmpdir(), "step05-migrations-"));
    temporaryDirectories.push(directory);
    await writeFile(join(directory, "001_create_flat_sales.sql"), "-- test");
    await writeFile(join(directory, "bad migration.sql"), "-- invalid");

    await expect(findMigrationFiles(directory)).rejects.toThrow(
      "Invalid SQL migration filename(s): bad migration.sql",
    );
  });
});
