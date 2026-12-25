export const DEPLOYMENT_TARGETS = ["step-05-dev", "step-05-deploy"] as const;

export type DeploymentTarget = (typeof DEPLOYMENT_TARGETS)[number];

export type TargetEnvironment = {
  target: DeploymentTarget;
  envFile: ".dev.vars" | ".deploy.vars";
};

export function isDeploymentTarget(value: string): value is DeploymentTarget {
  return (DEPLOYMENT_TARGETS as readonly string[]).includes(value);
}

export function parseExplicitTarget(argv: readonly string[]): DeploymentTarget {
  const indexes = argv.reduce<number[]>((matches, argument, index) => {
    if (argument === "--target") matches.push(index);
    return matches;
  }, []);

  if (indexes.length === 0) {
    throw new Error(
      "Missing --target. Use --target step-05-dev or --target step-05-deploy.",
    );
  }
  if (indexes.length !== 1) {
    throw new Error("Conflicting --target arguments are not allowed.");
  }

  const value = argv[indexes[0] + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(
      "Missing target value. Use --target step-05-dev or --target step-05-deploy.",
    );
  }
  if (!isDeploymentTarget(value)) {
    throw new Error(
      `Unknown deployment target '${value}'. Use step-05-dev or step-05-deploy.`,
    );
  }

  return value;
}

export function environmentFileFor(target: DeploymentTarget): TargetEnvironment {
  return target === "step-05-dev"
    ? { target, envFile: ".dev.vars" }
    : { target, envFile: ".deploy.vars" };
}

export function validateEnvironmentMarkers(
  target: DeploymentTarget,
  fileMarker: string | undefined,
  processMarker: string | undefined,
): void {
  if (processMarker !== undefined && processMarker !== target) {
    throw new Error(
      `Conflicting DATABASE_TARGET=${processMarker}; expected ${target}.`,
    );
  }
  if (fileMarker !== target) {
    throw new Error(
      `The selected environment file must contain DATABASE_TARGET=${target}.`,
    );
  }
}

export function validateTargetEnvironment(
  target: DeploymentTarget,
  fileEnvironment: Readonly<Record<string, string | undefined>>,
  existingEnvironment: Readonly<Record<string, string | undefined>>,
): void {
  validateEnvironmentMarkers(
    target,
    fileEnvironment.DATABASE_TARGET,
    existingEnvironment.DATABASE_TARGET,
  );

  const selectedDatabaseUrl = fileEnvironment.DATABASE_URL;
  if (!selectedDatabaseUrl || selectedDatabaseUrl.trim().length === 0) {
    throw new Error(
      "The selected environment file must contain a non-empty DATABASE_URL.",
    );
  }

  const existingDatabaseUrl = existingEnvironment.DATABASE_URL;
  if (
    existingDatabaseUrl !== undefined &&
    existingDatabaseUrl.trim().length > 0 &&
    existingDatabaseUrl !== selectedDatabaseUrl
  ) {
    throw new Error("Conflicting DATABASE_URL values; refusing to continue.");
  }
}
