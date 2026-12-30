import { Client } from "pg";

import { loadTargetEnvironment } from "./load-target-environment.js";

const CONNECTOR_ROLE = "learn_mcp_step_09_connector";
const FINAL_TABLES = [
  "public.customers",
  "public.categories",
  "public.products",
  "public.orders",
  "public.order_items",
] as const;

type RoleRow = {
  rolcanlogin: boolean;
  rolsuper: boolean;
  rolcreatedb: boolean;
  rolcreaterole: boolean;
  rolinherit: boolean;
  rolbypassrls: boolean;
};

type PrivilegeRow = {
  table_name: string;
  can_select: boolean;
  can_insert: boolean;
  can_update: boolean;
  can_delete: boolean;
  can_truncate: boolean;
  can_reference: boolean;
  can_trigger: boolean;
};

async function main(): Promise<void> {
  await loadTargetEnvironment(process.argv);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required for role verification.");

  const client = new Client({ connectionString });
  let asynchronousError: Error | undefined;
  let failure: unknown;

  client.on("error", (error: Error) => {
    asynchronousError ??= error;
  });

  try {
    await client.connect();

    const roleResult = await client.query<RoleRow>(
      `SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
              rolinherit, rolbypassrls
       FROM pg_roles
       WHERE rolname = $1`,
      [CONNECTOR_ROLE],
    );
    if (roleResult.rowCount !== 1) {
      throw new Error("Connector role verification failed: role was not found.");
    }

    const role = roleResult.rows[0];
    if (
      !role.rolcanlogin || role.rolsuper || role.rolcreatedb ||
      role.rolcreaterole || role.rolinherit || role.rolbypassrls
    ) {
      throw new Error("Connector role verification failed: unsafe role attributes detected.");
    }

    const membershipResult = await client.query(
      `SELECT 1
       FROM pg_auth_members AS membership
       JOIN pg_roles AS member ON member.oid = membership.member
       WHERE member.rolname = $1
       LIMIT 1`,
      [CONNECTOR_ROLE],
    );
    if (membershipResult.rowCount !== 0) {
      throw new Error("Connector role verification failed: inherited role membership detected.");
    }

    const privileges = await client.query<PrivilegeRow>(
      `SELECT table_name,
              has_table_privilege($1, table_name, 'SELECT') AS can_select,
              has_table_privilege($1, table_name, 'INSERT') AS can_insert,
              has_table_privilege($1, table_name, 'UPDATE') AS can_update,
              has_table_privilege($1, table_name, 'DELETE') AS can_delete,
              has_table_privilege($1, table_name, 'TRUNCATE') AS can_truncate,
              has_table_privilege($1, table_name, 'REFERENCES') AS can_reference,
              has_table_privilege($1, table_name, 'TRIGGER') AS can_trigger
       FROM unnest($2::text[]) AS tables(table_name)
       ORDER BY table_name`,
      [CONNECTOR_ROLE, [...FINAL_TABLES, "staging.flat_sales"]],
    );

    const expected = new Map<string, Omit<PrivilegeRow, "table_name">>();
    for (const tableName of FINAL_TABLES) {
      expected.set(tableName, {
        can_select: true, can_insert: true, can_update: true, can_delete: true,
        can_truncate: false, can_reference: false, can_trigger: false,
      });
    }
    expected.set("staging.flat_sales", {
      can_select: true, can_insert: false, can_update: false, can_delete: false,
      can_truncate: false, can_reference: false, can_trigger: false,
    });

    if (privileges.rowCount !== expected.size) {
      throw new Error("Connector privilege verification failed: unexpected privilege rows.");
    }
    for (const row of privileges.rows) {
      const expectedPrivileges = expected.get(row.table_name);
      if (!expectedPrivileges) {
        throw new Error("Connector privilege verification failed: unexpected table access.");
      }
      const privilegeNames = Object.keys(expectedPrivileges) as Array<keyof Omit<PrivilegeRow, "table_name">>;
      if (privilegeNames.some((name) => row[name] !== expectedPrivileges[name])) {
        throw new Error("Connector privilege verification failed: effective grants differ from policy.");
      }
    }

    const stagingAccess = await client.query<{ table_name: string }>(
      `SELECT format('%I.%I', table_schema, table_name) AS table_name
       FROM information_schema.tables
       WHERE table_schema = 'staging'
         AND has_table_privilege($1, format('%I.%I', table_schema, table_name), 'SELECT')
       ORDER BY table_name`,
      [CONNECTOR_ROLE],
    );
    if (stagingAccess.rows.map((row) => row.table_name).join(",") !== "staging.flat_sales") {
      throw new Error("Connector privilege verification failed: staging access is too broad.");
    }

    const unsafeObjects = await client.query(
      `SELECT n.nspname || '.' || c.relname AS object_name
       FROM pg_class AS c
       JOIN pg_namespace AS n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('v', 'm')
         AND n.nspname NOT IN ('pg_catalog', 'information_schema')
         AND has_table_privilege($1, c.oid, 'SELECT')
       UNION ALL
       SELECT n.nspname || '.' || p.proname AS object_name
       FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
       WHERE p.prosecdef
         AND n.nspname NOT IN ('pg_catalog', 'information_schema')
         AND has_function_privilege($1, p.oid, 'EXECUTE')
       ORDER BY object_name`,
      [CONNECTOR_ROLE],
    );
    if (unsafeObjects.rowCount !== 0) {
      throw new Error("Connector privilege verification failed: unsafe object access detected.");
    }

    if (asynchronousError) {
      throw new Error("Connector role verification failed: asynchronous database error.");
    }
    console.log("Connector role privileges passed for the selected target.");
  } catch (error) {
    failure = error;
  } finally {
    try {
      await client.end();
    } catch {
      if (!failure) failure = new Error("Connector role verification cleanup failed.");
    }
    if (asynchronousError && !failure) {
      failure = new Error("Connector role verification failed: asynchronous database error.");
    }
  }

  if (failure) {
    throw new Error(
      failure instanceof Error ? failure.message : "Connector role verification failed.",
    );
  }
}

await main();
