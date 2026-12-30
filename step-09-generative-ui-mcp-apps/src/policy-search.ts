import { z } from "zod";
import type { Client } from "pg";

import { EMBEDDING_DIMENSIONS, vectorLiteral } from "./embeddings.js";

export const DEFAULT_SEARCH_THRESHOLD = 0.70;

const thresholdSchema = z.number().min(0).max(1).optional();
export const searchPolicyInputSchema = z.object({
  question: z.string().trim().min(1).max(2000),
  threshold: thresholdSchema,
}).strict();
export const findProductsInputSchema = z.object({
  query: z.string().trim().min(1).max(2000),
  threshold: thresholdSchema,
}).strict();
export const addPolicyDocumentInputSchema = z.object({
  documentId: z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/),
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(20000),
}).strict();

export const policyPassageSchema = z.object({
  documentId: z.string(),
  line: z.number().int().positive(),
  content: z.string(),
  similarity: z.string(),
});
export const searchPolicyOutputSchema = z.object({
  abstained: z.boolean(),
  message: z.string().optional(),
  passages: z.array(policyPassageSchema),
});
export const productSearchResultSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  description: z.string(),
  similarity: z.string(),
});
export const findProductsOutputSchema = z.object({
  abstained: z.boolean(),
  message: z.string().optional(),
  products: z.array(productSearchResultSchema),
});
export const addPolicyDocumentOutputSchema = z.object({
  documentId: z.string(),
  passageCount: z.number().int().positive(),
  replaced: z.boolean(),
});

export type PolicyPassageInput = { line: number; content: string; embedding: number[] };

export function chunkPolicyDocument(content: string): string[] {
  const rules = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (rules.length === 0) throw new Error("The policy document must contain at least one rule.");
  if (rules.length > 200) throw new Error("The policy document has too many rules.");
  return rules.map((rule) => rule.replace(/^\d+[.)]\s+/, "").trim()).filter(Boolean);
}

export function validateVector(vector: number[]): number[] {
  if (vector.length !== EMBEDDING_DIMENSIONS || vector.some((value) => !Number.isFinite(value))) {
    throw new Error(`Each embedding must contain exactly ${EMBEDDING_DIMENSIONS} finite numbers.`);
  }
  return vector;
}

export async function runPolicySearch(client: Client, orgId: string, embedding: number[], threshold = DEFAULT_SEARCH_THRESHOLD) {
  validateVector(embedding);
  const result = await client.query<{ document_id: string; line: number; content: string; similarity: string }>(
    `SELECT document_id, line, content,
            (1 - (embedding <=> $1::vector))::numeric AS similarity
       FROM public.policy_passages
      WHERE org_id = $2
        AND (1 - (embedding <=> $1::vector)) >= $3::numeric
      ORDER BY similarity DESC, document_id ASC, line ASC
      LIMIT 3`,
    [vectorLiteral(embedding), orgId, threshold],
  );
  const passages = result.rows.map((row) => ({ documentId: row.document_id, line: row.line, content: row.content, similarity: row.similarity }));
  return passages.length > 0
    ? { abstained: false, passages }
    : { abstained: true, message: "The company's policies do not cover this question.", passages: [] };
}

export async function runProductSearch(client: Client, orgId: string, embedding: number[], threshold = DEFAULT_SEARCH_THRESHOLD) {
  validateVector(embedding);
  const result = await client.query<{ product_id: string; product_name: string; description: string; similarity: string }>(
    `SELECT product_id, product_name, description,
            (1 - (description_embedding <=> $1::vector))::numeric AS similarity
       FROM public.products
      WHERE org_id = $2
        AND description_embedding IS NOT NULL
        AND (1 - (description_embedding <=> $1::vector)) >= $3::numeric
      ORDER BY similarity DESC, product_id ASC
      LIMIT 3`,
    [vectorLiteral(embedding), orgId, threshold],
  );
  const products = result.rows.map((row) => ({ productId: row.product_id, productName: row.product_name, description: row.description, similarity: row.similarity }));
  return products.length > 0
    ? { abstained: false, products }
    : { abstained: true, message: "The company's product descriptions do not cover this search.", products: [] };
}

export async function replacePolicyDocument(client: Client, orgId: string, document: { documentId: string; title: string }, passages: PolicyPassageInput[]) {
  if (passages.length === 0) throw new Error("A policy document must contain at least one passage.");
  await client.query("DELETE FROM public.policy_documents WHERE org_id = $1 AND document_id = $2", [orgId, document.documentId]);
  await client.query("INSERT INTO public.policy_documents (org_id, document_id, title) VALUES ($1, $2, $3)", [orgId, document.documentId, document.title]);
  for (const passage of passages) {
    validateVector(passage.embedding);
    await client.query(
      "INSERT INTO public.policy_passages (org_id, document_id, line, content, embedding) VALUES ($1, $2, $3, $4, $5::vector)",
      [orgId, document.documentId, passage.line, passage.content, vectorLiteral(passage.embedding)],
    );
  }
  return { documentId: document.documentId, passageCount: passages.length, replaced: true };
}
