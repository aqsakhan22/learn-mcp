import { Client } from "pg";

type DatabaseEnv = {
  HYPERDRIVE?: {
    connectionString?: string;
  };
};

/** Run one operation against Neon through the bound Hyperdrive connection. */
export async function withDatabase<T>(
  environment: DatabaseEnv,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  const connectionString = environment.HYPERDRIVE?.connectionString;
  if (typeof connectionString !== "string" || connectionString.length === 0) {
    throw new Error("HYPERDRIVE.connectionString is not configured.");
  }

  const client = new Client({ connectionString });
  client.on("error", (error: Error) => {
    console.error("Neon client error:", error.message);
  });

  try {
    await client.connect();
    return await operation(client);
  } finally {
    await client.end().catch((error: Error) => {
      console.error("Neon client cleanup error:", error.message);
    });
  }
}
