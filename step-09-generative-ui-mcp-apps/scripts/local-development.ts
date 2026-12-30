import { readFile } from "node:fs/promises";
import { parse } from "dotenv";
import { Client } from "pg";

export const DEVELOPMENT_TARGET = "step-09-dev" as const;
export const DEVELOPMENT_BRANCH_ID = "REPLACE_WITH_STEP_09_DEV_BRANCH_ID" as const;
export const ENTERPRISE_BRANCH_ID = "REPLACE_WITH_STEP_09_ENTERPRISE_BRANCH_ID" as const;
export const CONNECTOR_ROLE = "learn_mcp_step_09_connector" as const;
export const DEVELOPMENT_CONNECTOR_FILE =
  "/private/tmp/step09-dev-connector.env" as const;
export const ENTERPRISE_CONNECTOR_FILE =
  "/private/tmp/step09-enterprise-connector.env" as const;

export type DevelopmentConnectorIdentity = {
  currentUser: string;
  branchId: string;
  roleBypassRls: boolean;
};

export function validateDevelopmentConnectorIdentity(
  identity: DevelopmentConnectorIdentity,
): void {
  if (identity.currentUser !== CONNECTOR_ROLE) {
    throw new Error("Local development requires the Step 09 connector role.");
  }
  if (identity.branchId !== DEVELOPMENT_BRANCH_ID) {
    throw new Error("Local development requires the Step 09 development branch.");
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

export async function verifyEnterpriseConnector(client: Client): Promise<void> {
  const result = await client.query<DevelopmentConnectorIdentity>(
    `SELECT current_user AS "currentUser",
            current_setting('neon.branch_id', true) AS "branchId",
            rolbypassrls AS "roleBypassRls"
     FROM pg_roles
     WHERE rolname = current_user`,
  );
  if (result.rowCount !== 1) {
    throw new Error("Enterprise connector identity could not be verified.");
  }
  const identity = result.rows[0];
  if (identity.currentUser !== CONNECTOR_ROLE || identity.branchId !== ENTERPRISE_BRANCH_ID || identity.roleBypassRls) {
    throw new Error("Enterprise local development requires the Step 09 connector on the enterprise branch without BYPASSRLS.");
  }
}

/** Load and verify only the protected step-09-dev connector for local tooling. */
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

/** Load and verify only the protected Step 09 enterprise connector for local tests. */
export async function loadEnterpriseConnectorConnectionString(): Promise<string> {
  const fileEnvironment = parse(await readFile(ENTERPRISE_CONNECTOR_FILE, "utf8"));
  const connectionString = fileEnvironment.DATABASE_URL;
  if (!connectionString) throw new Error("The protected enterprise connector file has no DATABASE_URL.");

  const client = new Client({ connectionString });
  try {
    await client.connect();
    await verifyEnterpriseConnector(client);
  } finally {
    await client.end().catch(() => undefined);
  }
  return connectionString;
}
