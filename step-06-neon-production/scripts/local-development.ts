import type { Client } from "pg";

export const DEVELOPMENT_TARGET = "step-06-dev" as const;
export const DEVELOPMENT_BRANCH_ID = "br-polished-sea-bijfzl90" as const;
export const CONNECTOR_ROLE = "learn_mcp_step_06_connector" as const;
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
    throw new Error("Local development requires the Step 06 connector role.");
  }
  if (identity.branchId !== DEVELOPMENT_BRANCH_ID) {
    throw new Error("Local development requires the Step 06 development branch.");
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
