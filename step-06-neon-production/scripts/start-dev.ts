import { spawn } from "node:child_process";

import {
  DEVELOPMENT_TARGET,
  loadDevelopmentConnectorConnectionString,
} from "./local-development.js";

async function main(): Promise<number> {
  let connectionString: string;
  try {
    connectionString = await loadDevelopmentConnectorConnectionString();
  } catch (error) {
    const message = error instanceof Error ? error.message : "verification failed";
    throw new Error(`Refusing local development: ${message}`);
  }

  const child = spawn("cf", ["dev"], {
    env: {
      ...process.env,
      DATABASE_TARGET: DEVELOPMENT_TARGET,
      HYPERDRIVE_LOCAL_CONNECTION_STRING: connectionString,
    },
    stdio: "inherit",
  });

  return await new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      resolve(code ?? (signal ? 1 : 0));
    });
  });
}

process.exitCode = await main();
