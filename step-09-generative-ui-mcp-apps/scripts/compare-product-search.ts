import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { parse } from "dotenv";

import { embedText, workersAiProvider } from "../src/embeddings.js";
import { runProductSearch } from "../src/policy-search.js";

const url = parse(await readFile("/private/tmp/step09-dev-connector.env", "utf8")).DATABASE_URL;
const ai = parse(await readFile(".env.workers-ai", "utf8"));
if (!url) throw new Error("Development connector credential is unavailable.");
const provider = workersAiProvider(ai.CLOUDFLARE_ACCOUNT_ID ?? "", ai.WORKERS_AI_API_TOKEN ?? "");
const questions = ["prod-002", "prod-013", "prod-010"] as const;
const client = new Client({ connectionString: url });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT set_config('app.tenant_id', $1, true)", ["demo-stockroom"]);
  const results = [];
  for (const question of questions) {
    const keyword = await client.query<{ product_id: string }>(
      "SELECT product_id FROM public.products WHERE org_id = $1 AND (product_id ILIKE $2 OR product_name ILIKE $2 OR description ILIKE $2) ORDER BY product_id LIMIT 3",
      ["demo-stockroom", `%${question}%`],
    );
    const semantic = await runProductSearch(client, "demo-stockroom", await embedText(provider, question), -1);
    results.push({ question, keywordHits: keyword.rows.map((row) => row.product_id), semanticHits: semantic.products.map((row) => row.productId) });
  }
  await client.query("ROLLBACK");
  console.log(JSON.stringify({ questions: results, conclusion: "Keyword search is retained for exact product-code lookups; no hybrid MCP tool was added because Prompt 7 evaluates retrieval, not an expanded product API." }, null, 2));
} finally { await client.end().catch(() => undefined); }
