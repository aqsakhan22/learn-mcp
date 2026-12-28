import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { parse } from "dotenv";
import { Client } from "pg";

import {
  DEVELOPMENT_CONNECTOR_FILE,
  DEVELOPMENT_TARGET,
  verifyDevelopmentConnector,
} from "./local-development.js";

async function main(): Promise<number> {
  let connectionString: string | undefined;
  try {
    const fileEnvironment = parse(await readFile(DEVELOPMENT_CONNECTOR_FILE, "utf8"));
    connectionString = fileEnvironment.DATABASE_URL;
    if (!connectionString) {
      throw new Error("The protected development connector file has no DATABASE_URL.");
    }

    const client = new Client({ connectionString });
    try {
      await client.connect();
      await verifyDevelopmentConnector(client);
    } finally {
      await client.end().catch(() => undefined);
    }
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
