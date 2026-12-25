import { describe, expect, it } from "vitest";

import {
  environmentFileFor,
  parseExplicitTarget,
  validateEnvironmentMarkers,
  validateTargetEnvironment,
} from "../scripts/target-environment.js";

describe("deployment target guards", () => {
  it("selects the development environment for step-05-dev", () => {
    const target = parseExplicitTarget(["node", "script", "--target", "step-05-dev"]);
    expect(environmentFileFor(target)).toEqual({
      target: "step-05-dev",
      envFile: ".dev.vars",
    });
  });

  it("selects the deployment environment for step-05-deploy", () => {
    const target = parseExplicitTarget([
      "node",
      "script",
      "--target",
      "step-05-deploy",
    ]);
    expect(environmentFileFor(target)).toEqual({
      target: "step-05-deploy",
      envFile: ".deploy.vars",
    });
  });

  it("rejects a missing target", () => {
    expect(() => parseExplicitTarget(["node", "script"])).toThrow(
      /Missing --target/,
    );
  });

  it("rejects unknown and conflicting targets", () => {
    expect(() =>
      parseExplicitTarget(["node", "script", "--target", "step-05-prod"]),
    ).toThrow(/Unknown deployment target/);
    expect(() =>
      parseExplicitTarget([
        "node",
        "script",
        "--target",
        "step-05-dev",
        "--target",
        "step-05-deploy",
      ]),
    ).toThrow(/Conflicting --target/);
  });

  it("rejects missing or mismatched environment markers", () => {
    expect(() =>
      validateEnvironmentMarkers("step-05-dev", undefined, undefined),
    ).toThrow(/selected environment file/);
    expect(() =>
      validateEnvironmentMarkers("step-05-dev", "step-05-deploy", undefined),
    ).toThrow(/selected environment file/);
    expect(() =>
      validateEnvironmentMarkers("step-05-deploy", "step-05-deploy", "step-05-dev"),
    ).toThrow(/Conflicting DATABASE_TARGET/);
  });

  it("accepts a selected file with no pre-existing DATABASE_URL", () => {
    expect(() =>
      validateTargetEnvironment(
        "step-05-dev",
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: "postgres://dummy" },
        {},
      ),
    ).not.toThrow();
  });

  it("accepts a matching pre-existing DATABASE_URL", () => {
    expect(() =>
      validateTargetEnvironment(
        "step-05-dev",
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: "postgres://dummy" },
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: "postgres://dummy" },
      ),
    ).not.toThrow();
  });

  it("rejects a conflicting DATABASE_URL without disclosing either URL", () => {
    const selectedUrl = "postgres://selected-dummy";
    const existingUrl = "postgres://existing-dummy";

    try {
      validateTargetEnvironment(
        "step-05-dev",
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: selectedUrl },
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: existingUrl },
      );
      throw new Error("Expected validation to fail.");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toMatch(/Conflicting DATABASE_URL/);
      expect(message).not.toContain(selectedUrl);
      expect(message).not.toContain(existingUrl);
    }
  });

  it("rejects a missing or empty DATABASE_URL in the selected file", () => {
    expect(() =>
      validateTargetEnvironment("step-05-dev", { DATABASE_TARGET: "step-05-dev" }, {}),
    ).toThrow(/non-empty DATABASE_URL/);
    expect(() =>
      validateTargetEnvironment(
        "step-05-dev",
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: "   " },
        {},
      ),
    ).toThrow(/non-empty DATABASE_URL/);
  });

  it("does not mutate the existing environment when validation fails", () => {
    const existingEnvironment = {
      DATABASE_TARGET: "step-05-dev",
      DATABASE_URL: "postgres://existing-dummy",
      PRESERVED_VALUE: "unchanged",
    };
    const before = { ...existingEnvironment };

    expect(() =>
      validateTargetEnvironment(
        "step-05-dev",
        { DATABASE_TARGET: "step-05-dev", DATABASE_URL: "postgres://other-dummy" },
        existingEnvironment,
      ),
    ).toThrow(/Conflicting DATABASE_URL/);
    expect(existingEnvironment).toEqual(before);
  });
});
