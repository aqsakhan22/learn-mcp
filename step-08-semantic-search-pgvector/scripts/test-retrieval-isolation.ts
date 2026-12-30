import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { parse } from "dotenv";

async function urlFrom(file: string): Promise<string> {
  const value = parse(await readFile(file, "utf8")).DATABASE_URL;
  if (!value) throw new Error("Required protected database credential is unavailable.");
  return value;
}

async function verifyDatabase(url: string, orgId: string, hiddenOrgId: string, expectedProductEmbeddings: number): Promise<void> {
  const client = new Client({ connectionString: url });
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [orgId]);
    const passages = await client.query<{ count: number; minimum: number; maximum: number }>(
      "SELECT COUNT(*)::integer AS count, MIN(vector_dims(embedding))::integer AS minimum, MAX(vector_dims(embedding))::integer AS maximum FROM public.policy_passages",
    );
    assert.equal(passages.rows[0]?.count, 6, `expected six passages for ${orgId}`);
    assert.equal(passages.rows[0]?.minimum, 1024);
    assert.equal(passages.rows[0]?.maximum, 1024);
    const metadata = await client.query<{ document_id: string; line: number; content: string }>(
      "SELECT document_id, line, content FROM public.policy_passages ORDER BY document_id, line",
    );
    assert.equal(metadata.rows.length, 6);
    assert.ok(metadata.rows.every((row) => row.content.length > 0 && row.line > 0));
    const products = await client.query<{ count: number; minimum: number; maximum: number }>(
      "SELECT COUNT(*)::integer AS count, MIN(vector_dims(description_embedding))::integer AS minimum, MAX(vector_dims(description_embedding))::integer AS maximum FROM public.products WHERE description_embedding IS NOT NULL",
    );
    assert.equal(products.rows[0]?.count, expectedProductEmbeddings, `unexpected product embedding count for ${orgId}`);
    if (expectedProductEmbeddings > 0) {
      assert.equal(products.rows[0]?.minimum, 1024);
      assert.equal(products.rows[0]?.maximum, 1024);
    }
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [hiddenOrgId]);
    const hidden = await client.query("SELECT COUNT(*)::integer AS count FROM public.policy_passages");
    assert.equal(hidden.rows[0]?.count, 0, `cross-tenant passages visible from ${orgId}`);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end().catch(() => undefined);
  }
}

await verifyDatabase(await urlFrom("/private/tmp/step08-dev-connector.env"), "demo-stockroom", "enterprise-verification", 13);
await verifyDatabase(await urlFrom("/private/tmp/step08-enterprise-connector.env"), "enterprise-verification", "demo-stockroom", 0);
console.log("Retrieval schema, 1024-dimensional vectors, citation metadata and cross-tenant isolation passed.");
