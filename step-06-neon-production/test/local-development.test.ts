import { describe, expect, it } from "vitest";

import {
  CONNECTOR_ROLE,
  DEVELOPMENT_BRANCH_ID,
  validateDevelopmentConnectorIdentity,
} from "../scripts/local-development.js";

describe("local development connector guard", () => {
  it("accepts only the expected development connector identity", () => {
    expect(() => validateDevelopmentConnectorIdentity({
      currentUser: CONNECTOR_ROLE,
      branchId: DEVELOPMENT_BRANCH_ID,
      roleBypassRls: false,
    })).not.toThrow();
  });

  it.each([
    { currentUser: "neondb_owner", branchId: DEVELOPMENT_BRANCH_ID, roleBypassRls: false },
    { currentUser: CONNECTOR_ROLE, branchId: "br-production", roleBypassRls: false },
    { currentUser: CONNECTOR_ROLE, branchId: DEVELOPMENT_BRANCH_ID, roleBypassRls: true },
  ])("rejects an unsafe local identity: %o", (identity) => {
    expect(() => validateDevelopmentConnectorIdentity(identity)).toThrow();
  });
});
