export const EMBEDDING_MODEL = "@cf/baai/bge-m3";
export const EMBEDDING_DIMENSIONS = 1024;

export type EmbeddingProvider = {
  run(model: string, input: { text: string[] }): Promise<unknown>;
};

export function workersAiProvider(accountId: string, token: string): EmbeddingProvider {
  if (!accountId || !token) throw new Error("Workers AI credentials are required.");
  return {
    async run(_model, input) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/baai/bge-m3`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error(`Workers AI embedding request failed with HTTP ${response.status}.`);
      const body = await response.json() as { result?: unknown };
      return body.result;
    },
  };
}

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (const character of text) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Stable, network-free vectors for unit tests and local CI only. */
export function deterministicEmbedding(text: string): number[] {
  const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  for (const token of tokens) {
    const seed = hashSeed(token);
    const index = seed % EMBEDDING_DIMENSIONS;
    vector[index] += 1;
  }
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return vector.map((value) => value / magnitude);
}

function validateEmbedding(value: unknown): number[] {
  if (!Array.isArray(value) || value.length !== EMBEDDING_DIMENSIONS || value.some((number) => typeof number !== "number" || !Number.isFinite(number))) {
    throw new Error(`Embedding provider returned a vector that is not ${EMBEDDING_DIMENSIONS}-dimensional.`);
  }
  return value as number[];
}

export async function embedText(provider: EmbeddingProvider, text: string): Promise<number[]> {
  const response = await provider.run(EMBEDDING_MODEL, { text: [text] });
  const data = (response as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length !== 1) throw new Error("Embedding provider returned an invalid response.");
  return validateEmbedding(data[0]);
}

export function vectorLiteral(vector: number[]): string {
  return `[${validateEmbedding(vector).join(",")}]`;
}

export function embeddingMode(value: string | undefined): "workers-ai" | "deterministic" {
  if (value === undefined || value === "workers-ai") return "workers-ai";
  if (value === "deterministic") return "deterministic";
  throw new Error("EMBEDDING_MODE must be workers-ai or deterministic.");
}
