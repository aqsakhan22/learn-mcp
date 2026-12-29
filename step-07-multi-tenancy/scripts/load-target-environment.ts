import { readFile } from "node:fs/promises";

import { parse, populate } from "dotenv";

import {
  environmentFileFor,
  parseExplicitTarget,
  validateEnvironmentMarkers,
  validateTargetEnvironment,
  type TargetEnvironment,
} from "./target-environment.js";

export async function loadTargetEnvironment(
  argv: readonly string[] = process.argv,
): Promise<TargetEnvironment> {
  const target = parseExplicitTarget(argv);

  // Reject a conflicting shell marker before reading or loading another file.
  if (
    process.env.DATABASE_TARGET !== undefined &&
    process.env.DATABASE_TARGET !== target
  ) {
    validateEnvironmentMarkers(target, target, process.env.DATABASE_TARGET);
  }

  const selection = environmentFileFor(target);
  let contents: string;
  try {
    contents = await readFile(selection.envFile, "utf8");
  } catch {
    throw new Error(
      `Missing ${selection.envFile}; create it locally with DATABASE_TARGET=${target} and the required credentials.`,
    );
  }

  const fileEnvironment = parse(contents);
  validateTargetEnvironment(target, fileEnvironment, process.env);

  // All validation happens before this single mutation of process.env.
  populate(process.env, fileEnvironment, { override: true });

  return selection;
}
