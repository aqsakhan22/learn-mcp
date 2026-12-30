import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { parse } from "dotenv";

import { deterministicEmbedding } from "../src/embeddings.js";
import { replacePolicyDocument, runPolicySearch, runProductSearch } from "../src/policy-search.js";

async function connectorUrl(): Promise<string> {
  const value = parse(await readFile("/private/tmp/step08-dev-connector.env", "utf8")).DATABASE_URL;
  if (!value) throw new Error("Step 08 development connector credential is unavailable.");
  return value;
}

const client = new Client({ connectionString: await connectorUrl() });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT set_config('app.tenant_id', $1, true)", ["demo-stockroom"]);
  const queryVector = deterministicEmbedding("discount rules for new customers");
  const policy = await runPolicySearch(client, "demo-stockroom", queryVector, -1);
  assert.equal(policy.abstained, false);
  assert.equal(policy.passages.length, 3);
  assert.ok(policy.passages.every((passage) => passage.documentId.length > 0 && passage.line > 0));
  const abstained = await runPolicySearch(client, "demo-stockroom", queryVector, 1);
  assert.equal(abstained.abstained, true);
  const products = await runProductSearch(client, "demo-stockroom", queryVector, -1);
  assert.equal(products.abstained, false);
  assert.equal(products.products.length, 3);
  const crossTenant = await runPolicySearch(client, "enterprise-verification", queryVector, -1);
  assert.equal(crossTenant.passages.length, 0);
  const temporary = `replacement-${Date.now()}`;
  const replaced = await replacePolicyDocument(client, "demo-stockroom", { documentId: temporary, title: "Temporary replacement" }, [
    { line: 1, content: "Temporary rule one", embedding: deterministicEmbedding("Temporary rule one") },
    { line: 2, content: "Temporary rule two", embedding: deterministicEmbedding("Temporary rule two") },
  ]);
  assert.equal(replaced.passageCount, 2);
  const count = await client.query("SELECT COUNT(*)::integer AS count FROM public.policy_passages WHERE org_id = $1 AND document_id = $2", ["demo-stockroom", temporary]);
  assert.equal(count.rows[0]?.count, 2);
  await client.query("ROLLBACK");
  console.log("Authorized retrieval, explicit abstention, product search, cross-tenant isolation and rollback-safe document replacement passed.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  throw error;
} finally {
  await client.end().catch(() => undefined);
}
