import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import type { TrustedMcpContext } from "../mcp-auth.js";

const columnSchema = z.object({ name: z.string(), type: z.string(), nullable: z.boolean(), constraints: z.array(z.string()) });
const tableSchema = z.object({
  name: z.string(), columns: z.array(columnSchema), primaryKey: z.array(z.string()),
  foreignKeys: z.array(z.object({ columns: z.array(z.string()), references: z.string() })),
  uniqueConstraints: z.array(z.array(z.string())),
});
const describeSchemaOutputSchema = z.object({ tables: z.array(tableSchema) });

const schema = {
  tables: [
    { name: "customers", columns: [
      { name: "org_id", type: "text", nullable: false, constraints: ["PRIMARY KEY"] },
      { name: "customer_id", type: "text", nullable: false, constraints: ["PRIMARY KEY"] },
      { name: "customer_name", type: "text", nullable: false, constraints: [] },
      { name: "customer_email", type: "text", nullable: false, constraints: [] },
      { name: "customer_city", type: "text", nullable: false, constraints: [] },
    ], primaryKey: ["org_id", "customer_id"], foreignKeys: [], uniqueConstraints: [["org_id", "customer_email"]] },
    { name: "categories", columns: [
      { name: "org_id", type: "text", nullable: false, constraints: ["PRIMARY KEY"] },
      { name: "category_id", type: "text", nullable: false, constraints: ["PRIMARY KEY"] },
      { name: "category_name", type: "text", nullable: false, constraints: [] },
    ], primaryKey: ["org_id", "category_id"], foreignKeys: [], uniqueConstraints: [["org_id", "category_name"]] },
    { name: "products", columns: [
      { name: "org_id", type: "text", nullable: false, constraints: ["PRIMARY KEY", "FOREIGN KEY"] },
      { name: "product_id", type: "text", nullable: false, constraints: ["PRIMARY KEY"] },
      { name: "product_name", type: "text", nullable: false, constraints: [] },
      { name: "category_id", type: "text", nullable: false, constraints: ["FOREIGN KEY"] },
      { name: "current_unit_price", type: "numeric(12,2)", nullable: true, constraints: ["CHECK (current_unit_price >= 0)"] },
    ], primaryKey: ["org_id", "product_id"], foreignKeys: [{ columns: ["org_id", "category_id"], references: "categories(org_id, category_id)" }], uniqueConstraints: [["org_id", "product_name"]] },
    { name: "orders", columns: [
      { name: "org_id", type: "text", nullable: false, constraints: ["PRIMARY KEY", "FOREIGN KEY"] },
      { name: "order_id", type: "text", nullable: false, constraints: ["PRIMARY KEY"] },
      { name: "order_date", type: "date", nullable: false, constraints: [] },
      { name: "customer_id", type: "text", nullable: false, constraints: ["FOREIGN KEY"] },
    ], primaryKey: ["org_id", "order_id"], foreignKeys: [{ columns: ["org_id", "customer_id"], references: "customers(org_id, customer_id)" }], uniqueConstraints: [] },
    { name: "order_items", columns: [
      { name: "org_id", type: "text", nullable: false, constraints: ["PRIMARY KEY", "FOREIGN KEY"] },
      { name: "order_id", type: "text", nullable: false, constraints: ["PRIMARY KEY", "FOREIGN KEY"] },
      { name: "line_number", type: "integer", nullable: false, constraints: ["PRIMARY KEY", "CHECK (line_number > 0)"] },
      { name: "product_id", type: "text", nullable: false, constraints: ["FOREIGN KEY"] },
      { name: "unit_price", type: "numeric(12,2)", nullable: false, constraints: ["CHECK (unit_price >= 0)"] },
      { name: "quantity", type: "integer", nullable: false, constraints: ["CHECK (quantity > 0)"] },
    ], primaryKey: ["org_id", "order_id", "line_number"], foreignKeys: [
      { columns: ["org_id", "order_id"], references: "orders(org_id, order_id)" },
      { columns: ["org_id", "product_id"], references: "products(org_id, product_id)" },
    ], uniqueConstraints: [] },
  ],
} as const;

function errorResult(message: string) { return { content: [{ type: "text" as const, text: message }], isError: true }; }

export function registerDescribeSchemaTool(server: McpServer, requestContext?: TrustedMcpContext): void {
  server.registerTool("describe_schema", {
    title: "Describe business schema",
    description: "Describe Stockroom's five normalized business tables, keys, relationships, and constraints. Authentication tables and unrelated database metadata are excluded.",
    inputSchema: z.object({}).strict(), outputSchema: describeSchemaOutputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => {
    if (!requestContext) return errorResult("Forbidden (403): trusted company context is required.");
    const value = { tables: schema.tables.map((table) => ({ ...table, columns: [...table.columns], primaryKey: [...table.primaryKey], foreignKeys: [...table.foreignKeys], uniqueConstraints: table.uniqueConstraints.map((constraint) => [...constraint]) })) };
    return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
  });
}
