import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const greetInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name must not be empty.")
    .max(100, "Name must be 100 characters or fewer.")
    .describe(
      "The person's name to greet. Must be a non-empty string of at most 100 characters."
    )
});

const greetOutputSchema = z.object({
  greeting: z.string().describe("The personalized greeting message.")
});

export function registerGreetTool(server: McpServer): void {
  server.registerTool(
    "greet",
    {
      title: "Greet",
      description:
        "Return a friendly, personalized greeting for a person. Use this when the user asks to greet someone by name.",
      inputSchema: greetInputSchema,
      outputSchema: greetOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to the Stockroom MCP server.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting }
      };
    }
  );
}
