import { describe, expect, it } from "vitest";

import { withDatabase } from "../src/db.js";

describe("Hyperdrive database access", () => {
  it("fails closed when the Hyperdrive binding is missing", async () => {
    await expect(withDatabase({}, async () => undefined)).rejects.toThrow(
      "HYPERDRIVE.connectionString is not configured.",
    );
  });

  it("does not accept a legacy DATABASE_URL-shaped environment", async () => {
    await expect(withDatabase(
      { DATABASE_URL: "postgresql://must-not-be-used" } as never,
      async () => undefined,
    )).rejects.toThrow("HYPERDRIVE.connectionString is not configured.");
  });
});
