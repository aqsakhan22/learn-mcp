import { describe, expect, it } from "vitest";
import { deterministicEmbedding, EMBEDDING_DIMENSIONS, vectorLiteral } from "../src/embeddings.js";

describe("deterministic embeddings", () => {
  it("produces stable normalized vectors with the model dimension", () => {
    const first = deterministicEmbedding("returns for unopened items");
    expect(first).toEqual(deterministicEmbedding("returns for unopened items"));
    expect(first).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(Math.sqrt(first.reduce((sum, value) => sum + value * value, 0))).toBeCloseTo(1, 8);
    expect(vectorLiteral(first).split(",")).toHaveLength(EMBEDDING_DIMENSIONS);
  });
});
