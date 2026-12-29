import { readFile } from "node:fs/promises";
import { parse } from "dotenv";
import { Client } from "pg";

export const DEVELOPMENT_TARGET = "step-07-dev" as const;
export const DEVELOPMENT_BRANCH_ID = "br-silent-darkness-bif5yf7n" as const;
export const CONNECTOR_ROLE = "learn_mcp_step_07_connector" as const;
export const DEVELOPMENT_CONNECTOR_FILE =
  "/private/tmp/step06-dev-connector.env" as const;

export type DevelopmentConnectorIdentity = {
  currentUser: string;
  branchId: string;
  roleBypassRls: boolean;
};

export function validateDevelopmentConnectorIdentity(
  identity: DevelopmentConnectorIdentity,
): void {
  if (identity.currentUser !== CONNECTOR_ROLE) {
    throw new Error("Local development requires the Step 07 connector role.");
  }
  if (identity.branchId !== DEVELOPMENT_BRANCH_ID) {
    throw new Error("Local development requires the Step 07 development branch.");
  }
  if (identity.roleBypassRls) {
    throw new Error("Local development requires a connector role without BYPASSRLS.");
  }
}

export async function verifyDevelopmentConnector(client: Client): Promise<void> {
  const result = await client.query<DevelopmentConnectorIdentity>(
    `SELECT current_user AS "currentUser",
            current_setting('neon.branch_id', true) AS "branchId",
            rolbypassrls AS "roleBypassRls"
     FROM pg_roles
     WHERE rolname = current_user`,
  );
  if (result.rowCount !== 1) {
    throw new Error("Local development connector identity could not be verified.");
  }
  validateDevelopmentConnectorIdentity(result.rows[0]);
}

/** Load and verify only the protected step-07-dev connector for local tooling. */
export async function loadDevelopmentConnectorConnectionString(): Promise<string> {
  const fileEnvironment = parse(await readFile(DEVELOPMENT_CONNECTOR_FILE, "utf8"));
  const connectionString = fileEnvironment.DATABASE_URL;
  if (!connectionString) throw new Error("The protected development connector file has no DATABASE_URL.");

  const client = new Client({ connectionString });
  try {
    await client.connect();
    await verifyDevelopmentConnector(client);
  } finally {
    await client.end().catch(() => undefined);
  }
  return connectionString;
}
