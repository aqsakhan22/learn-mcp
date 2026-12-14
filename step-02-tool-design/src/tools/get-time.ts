import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const getTimeInputSchema = z.object({
  timezone: z
    .string()
    .min(1, "Timezone must not be empty when provided.")
    .max(64, "Timezone must be 64 characters or fewer.")
    .describe(
      "Optional IANA timezone name of at most 64 characters (for example, \"UTC\", \"America/New_York\", \"Asia/Karachi\"). Defaults to UTC when omitted."
    )
    .optional()
});

const getTimeOutputSchema = z.object({
  timezone: z.string().describe("The IANA timezone the time was resolved in."),
  currentTime: z
    .string()
    .describe("The current date and time formatted for the requested timezone."),
  isoUtc: z.string().describe("The current time as an ISO 8601 UTC timestamp.")
});

function formatCurrentTime(timezone: string, now: Date): string {
  // Intl throws a RangeError when the timezone is not a valid IANA name.
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    dateStyle: "full",
    timeStyle: "long"
  });
  return formatter.format(now);
}

export function registerGetTimeTool(server: McpServer): void {
  server.registerTool(
    "get_time",
    {
      title: "Get time",
      description:
        "Return the current time in a requested IANA timezone. Use this when the user asks for the current time, optionally in a specific timezone. Defaults to UTC when no timezone is provided.",
      inputSchema: getTimeInputSchema,
      outputSchema: getTimeOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    async ({ timezone }) => {
      // Default to UTC only when the timezone argument is omitted.
      const resolvedTimezone = timezone ?? "UTC";
      const now = new Date();

      let currentTime: string;
      try {
        currentTime = formatCurrentTime(resolvedTimezone, now);
      } catch {
        // Fixed message: never echo the invalid input or expose internal error text.
        return {
          content: [
            {
              type: "text",
              text: "Invalid IANA timezone. Provide a valid IANA timezone name such as \"UTC\", \"America/New_York\", or \"Asia/Karachi\"."
            }
          ],
          isError: true
        };
      }

      const isoUtc = now.toISOString();
      const summary = `Current time in ${resolvedTimezone}: ${currentTime} (${isoUtc}).`;

      return {
        content: [{ type: "text", text: summary }],
        structuredContent: {
          timezone: resolvedTimezone,
          currentTime,
          isoUtc
        }
      };
    }
  );
}
