import type { Client } from "pg";

/** Set transaction-local tenant context; callers must already be inside a transaction. */
export async function setTenant(client: Client, organizationId: string): Promise<void> {
  if (!organizationId) throw new Error("A tenant identifier is required.");
  await client.query("SELECT set_config('app.tenant_id', $1, true)", [organizationId]);
}
