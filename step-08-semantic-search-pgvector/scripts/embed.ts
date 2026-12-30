import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { parse } from "dotenv";

import { POLICY_COMPANIES, type PolicyDocument } from "../src/policies.js";
import { deterministicEmbedding, embedText, embeddingMode, vectorLiteral, workersAiProvider, type EmbeddingProvider } from "../src/embeddings.js";
import { loadTargetEnvironment } from "./load-target-environment.js";

const ENTERPRISE_OWNER_FILE = "/private/tmp/step08-enterprise-owner.env";

async function envFileValue(file: string, key: string): Promise<string | undefined> {
  return parse(await readFile(file, "utf8"))[key];
}

async function ingestCompany(connectionString: string, orgId: string, documents: PolicyDocument[], provider: EmbeddingProvider, mode: "workers-ai" | "deterministic"): Promise<{ passages: number; products: number }> {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [orgId]);
    await client.query("DELETE FROM public.policy_documents WHERE org_id = $1", [orgId]);
    let passageCount = 0;
    for (const document of documents) {
      await client.query("INSERT INTO public.policy_documents (org_id, document_id, title) VALUES ($1, $2, $3)", [orgId, document.documentId, document.title]);
      for (const [index, content] of document.rules.entries()) {
        const vector = vectorLiteral(mode === "deterministic" ? deterministicEmbedding(content) : await embedText(provider, content));
        await client.query("INSERT INTO public.policy_passages (org_id, document_id, line, content, embedding) VALUES ($1, $2, $3, $4, $5::vector)", [orgId, document.documentId, index + 1, content, vector]);
        passageCount += 1;
      }
    }
    const products = await client.query<{ product_id: string; description: string }>("SELECT product_id, description FROM public.products WHERE org_id = $1 AND description IS NOT NULL ORDER BY product_id", [orgId]);
    for (const product of products.rows) {
      const vector = vectorLiteral(mode === "deterministic" ? deterministicEmbedding(product.description) : await embedText(provider, product.description));
      await client.query("UPDATE public.products SET description_embedding = $1::vector WHERE org_id = $2 AND product_id = $3", [vector, orgId, product.product_id]);
    }
    await client.query("COMMIT");
    return { passages: passageCount, products: products.rowCount ?? 0 };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end().catch(() => undefined);
  }
}

const target = await loadTargetEnvironment(process.argv);
const mode = embeddingMode(process.env.EMBEDDING_MODE);
const workersAi = parse(await readFile(".env.workers-ai", "utf8"));
const sharedUrl = process.env.DATABASE_URL;
if (!sharedUrl) throw new Error("DATABASE_URL is missing from the selected environment.");
const provider = mode === "deterministic"
  ? { run: async () => ({ data: [deterministicEmbedding("unused")] }) }
  : workersAiProvider(workersAi.CLOUDFLARE_ACCOUNT_ID ?? "", workersAi.WORKERS_AI_API_TOKEN ?? "");
const requestedOrgIndex = process.argv.indexOf("--org-id");
const requestedOrgId = requestedOrgIndex >= 0 ? process.argv[requestedOrgIndex + 1] : undefined;
const tierIndex = process.argv.indexOf("--tier");
const tier = tierIndex < 0 ? "shared" : process.argv[tierIndex + 1];
if (tier !== "shared" && tier !== "dedicated") throw new Error("--tier must be shared or dedicated.");
if (tier === "dedicated" && target.target !== "step-08") throw new Error("Dedicated embedding onboarding is restricted to --target step-08.");
if (requestedOrgId && (requestedOrgId.startsWith("--") || requestedOrgId === "demo-stockroom" || requestedOrgId === "enterprise-verification")) {
  throw new Error("--org-id must be a new non-fixture organization identifier.");
}
if (requestedOrgId) {
  const destinationUrl = tier === "dedicated"
    ? await envFileValue(ENTERPRISE_OWNER_FILE, "DATABASE_URL")
    : sharedUrl;
  if (!destinationUrl) throw new Error("The protected enterprise owner credential is required for dedicated embedding onboarding.");
  const result = await ingestCompany(destinationUrl, requestedOrgId, POLICY_COMPANIES["demo-stockroom"], provider, mode);
  console.log(`Embedded ${result.passages} policy passages and ${result.products} product descriptions for the requested tenant.`);
  process.exit(0);
}

const sharedResult = await ingestCompany(sharedUrl, "demo-stockroom", POLICY_COMPANIES["demo-stockroom"], provider, mode);
const enterpriseUrl = await envFileValue(ENTERPRISE_OWNER_FILE, "DATABASE_URL");
if (!enterpriseUrl) throw new Error("The protected enterprise owner credential is required to embed enterprise policies.");
const enterpriseResult = await ingestCompany(enterpriseUrl, "enterprise-verification", POLICY_COMPANIES["enterprise-verification"], provider, mode);
console.log(`Embedded ${sharedResult.passages + enterpriseResult.passages} policy passages and ${sharedResult.products + enterpriseResult.products} product descriptions for ${target.target}.`);
