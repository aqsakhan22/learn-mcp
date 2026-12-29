import { describe, expect, it } from "vitest";

import { signUpFailureMessage } from "../src/sign-up.js";

describe("sign-up error messages", () => {
  it("maps known provider statuses to useful safe messages", () => {
    expect(signUpFailureMessage(400)).toBe("Please check your name, email and password and try again.");
    expect(signUpFailureMessage(409)).toBe("An account with that email already exists.");
  });

  it("does not expose provider response details", () => {
    expect(signUpFailureMessage(500)).not.toContain("database");
    expect(signUpFailureMessage(500)).not.toContain("password");
  });
});
