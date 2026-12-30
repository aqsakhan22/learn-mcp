import { Client } from "pg";
import type { TrustedMcpContext } from "./mcp-auth.js";

type DatabaseEnv = {
  HYPERDRIVE?: {
    connectionString?: string;
  };
  [bindingName: string]: unknown;
};

export class UncertainCommitError extends Error {
  constructor() {
    super("The database commit outcome is uncertain; do not retry automatically.");
    this.name = "UncertainCommitError";
  }
}

type TenantTransactionOptions = {
  isolationLevel?: "repeatable read";
  readOnly?: boolean;
};

function connectionStringFrom(environment: DatabaseEnv): string {
  const connectionString = environment.HYPERDRIVE?.connectionString;
  if (typeof connectionString !== "string" || connectionString.length === 0) {
    throw new Error("HYPERDRIVE.connectionString is not configured.");
  }
  return connectionString;
}

async function routedConnectionString(environment: DatabaseEnv, orgId: string): Promise<string> {
  const sharedConnectionString = connectionStringFrom(environment);
  const registryClient = new Client({ connectionString: sharedConnectionString });
  try {
    await registryClient.connect();
    const result = await registryClient.query<{ tier: string; database_binding_name: string }>(
      "SELECT tier, database_binding_name FROM public.tenants WHERE org_id = $1",
      [orgId],
    );
    const tenant = result.rows[0];
    if (!tenant || (tenant.tier !== "shared" && tenant.tier !== "dedicated")) {
      throw new Error("No valid tenant routing record exists.");
    }
    if (tenant.tier === "shared") {
      if (tenant.database_binding_name !== "HYPERDRIVE") throw new Error("Shared tenant has an invalid database binding.");
      return sharedConnectionString;
    }
    if (tenant.database_binding_name === "HYPERDRIVE") throw new Error("Dedicated tenant cannot use the shared database binding.");
    const binding = environment[tenant.database_binding_name];
    if (typeof binding !== "object" || binding === null || typeof (binding as { connectionString?: unknown }).connectionString !== "string") {
      throw new Error("Dedicated tenant database binding is not configured.");
    }
    return (binding as { connectionString: string }).connectionString;
  } finally {
    await registryClient.end().catch(() => undefined);
  }
}

function safeError(error: unknown, fallback: string): Error {
  return error instanceof Error ? new Error(fallback) : new Error(fallback);
}

/** Run one operation against Neon through the bound Hyperdrive connection. */
export async function withDatabase<T>(
  environment: DatabaseEnv,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  const connectionString = connectionStringFrom(environment);

  const client = new Client({ connectionString });
  client.on("error", (error: Error) => {
    console.error("Neon client error.");
  });

  try {
    await client.connect();
    return await operation(client);
  } finally {
    await client.end().catch((error: Error) => {
      console.error("Neon client cleanup error.");
    });
  }
}

/** Execute one business operation with transaction-local, trusted tenant context. */
export async function forTenant<T>(
  environment: DatabaseEnv,
  context: Pick<TrustedMcpContext, "orgId">,
  operation: (client: Client) => Promise<T>,
  options: TenantTransactionOptions = {},
): Promise<T> {
  if (typeof context.orgId !== "string" || context.orgId.length === 0) {
    throw new Error("A trusted company context is required.");
  }

  const client = new Client({ connectionString: await routedConnectionString(environment, context.orgId) });
  let transactionOpen = false;
  let commitAttempted = false;
  let asynchronousClientError: unknown;
  client.on("error", (error: Error) => {
    asynchronousClientError ??= error;
  });

  try {
    await client.connect();
    const isolation = options.isolationLevel ? ` ISOLATION LEVEL ${options.isolationLevel.toUpperCase()}` : "";
    const readOnly = options.readOnly ? " READ ONLY" : "";
    await client.query(`BEGIN TRANSACTION${isolation}${readOnly}`);
    transactionOpen = true;
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [context.orgId]);

    const result = await operation(client);
    commitAttempted = true;
    try {
      await client.query("COMMIT");
      transactionOpen = false;
    } catch {
      transactionOpen = false;
      throw new UncertainCommitError();
    }
    if (asynchronousClientError) throw safeError(asynchronousClientError, "The database connection failed.");
    return result;
  } catch (error) {
    if (transactionOpen && !commitAttempted) {
      try {
        await client.query("ROLLBACK");
        transactionOpen = false;
      } catch {
        // Preserve the original operation failure; cleanup is best effort.
      }
    }
    throw error;
  } finally {
    try {
      await client.end();
    } catch {
      // Connection cleanup must not replace an operation or commit result.
    }
  }
}
