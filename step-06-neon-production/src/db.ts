import { Client } from "pg";

type DatabaseEnv = { DATABASE_URL?: string };

/** Run one operation against Neon using a request-scoped client. */
export async function withDatabase<T>(
  environment: DatabaseEnv,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  const connectionString = environment.DATABASE_URL;
  if (typeof connectionString !== "string" || connectionString.length === 0) {
    throw new Error("DATABASE_URL is not configured.");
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
