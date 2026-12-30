import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { parse } from "dotenv";

import { POLICY_COMPANIES } from "../src/policies.js";
import { deterministicEmbedding, embedText, workersAiProvider } from "../src/embeddings.js";
import { runPolicySearch } from "../src/policy-search.js";
import { loadTargetEnvironment } from "./load-target-environment.js";

type Case = { orgId: string; question: string; expected: "abstain" | { documentId: string; line: number } };
const cases = JSON.parse(await readFile("evals/retrieval.json", "utf8")) as Case[];
const candidates = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.75];

function matches(rows: Array<{ documentId: string; line: number }>, expected: Case["expected"]): boolean {
  return expected !== "abstain" && rows.some((row) => row.documentId === expected.documentId && row.line === expected.line);
}

async function offlineScore(threshold: number): Promise<{ found: number; abstained: number }> {
  let found = 0;
  let abstained = 0;
  for (const testCase of cases) {
    const corpus = POLICY_COMPANIES[testCase.orgId].flatMap((document) => document.rules.map((content, index) => ({ documentId: document.documentId, line: index + 1, vector: deterministicEmbedding(content) })));
    const query = deterministicEmbedding(testCase.question);
    const rows = corpus.map((row) => ({ ...row, similarity: row.vector.reduce((sum, value, index) => sum + value * query[index], 0) })).filter((row) => row.similarity >= threshold).sort((a, b) => b.similarity - a.similarity).slice(0, 3);
    if (testCase.expected === "abstain" ? rows.length === 0 : matches(rows, testCase.expected)) found += testCase.expected === "abstain" ? 0 : 1;
    if (testCase.expected === "abstain" && rows.length === 0) abstained += 1;
  }
  return { found, abstained };
}

async function realScore(threshold: number): Promise<{ found: number; abstained: number }> {
  await loadTargetEnvironment(process.argv);
  const aiEnv = parse(await readFile(".env.workers-ai", "utf8"));
  const provider = workersAiProvider(aiEnv.CLOUDFLARE_ACCOUNT_ID ?? "", aiEnv.WORKERS_AI_API_TOKEN ?? "");
  const urls = new Map<string, string>([
    ["demo-stockroom", parse(await readFile("/private/tmp/step08-dev-connector.env", "utf8")).DATABASE_URL ?? ""],
    ["enterprise-verification", parse(await readFile("/private/tmp/step08-enterprise-connector.env", "utf8")).DATABASE_URL ?? ""],
  ]);
  const clients = new Map<string, Client>();
  try {
    for (const [orgId, url] of urls) { const client = new Client({ connectionString: url }); await client.connect(); clients.set(orgId, client); }
    let found = 0;
    let abstained = 0;
    const embeddings = new Map<string, number[]>();
    for (const testCase of cases) {
      const embedding = embeddings.get(testCase.question) ?? await embedText(provider, testCase.question);
      embeddings.set(testCase.question, embedding);
      const client = clients.get(testCase.orgId)!;
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [testCase.orgId]);
      const result = await runPolicySearch(client, testCase.orgId, embedding, threshold);
      await client.query("ROLLBACK");
      if (testCase.expected === "abstain" ? result.abstained : matches(result.passages, testCase.expected)) found += testCase.expected === "abstain" ? 0 : 1;
      if (testCase.expected === "abstain" && result.abstained) abstained += 1;
    }
    return { found, abstained };
  } finally { await Promise.all([...clients.values()].map((client) => client.end().catch(() => undefined))); }
}

const offline = process.argv.includes("--offline");
const scores = [];
for (const threshold of candidates) scores.push({ threshold, ...(offline ? await offlineScore(threshold) : await realScore(threshold)) });
const selected = scores.sort((a, b) => (b.found + b.abstained) - (a.found + a.abstained) || b.threshold - a.threshold)[0];
console.log(JSON.stringify({ mode: offline ? "deterministic" : "workers-ai", totalAnswerCases: 10, totalAbstainCases: 2, scores, selected }, null, 2));
if (selected.found < 10 || selected.abstained < 2) process.exitCode = 1;
