import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/** True when the runtime recognizes the string as an IANA time zone. */
function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    // Intl throws a RangeError for an unknown zone.
    return false;
  }
}

const GetTimeInput = z.object({
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimeZone, {
      message:
        "Unknown time zone. Use an IANA name such as \"Asia/Karachi\", \"Europe/London\" or \"America/New_York\".",
    })
    .optional()
    .describe(
      "IANA time zone name, for example \"Asia/Karachi\" or \"America/New_York\". " +
        "Leave it out to get the time in UTC.",
    ),
});

const GetTimeOutput = z.object({
  timezone: z.string().describe("The IANA time zone used."),
  iso: z.string().describe("The current instant in ISO 8601, in UTC."),
  localTime: z.string().describe("The current date and time, readable, in that time zone."),
});

export function registerGetTime(server: McpServer): void {
  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Return the current date and time. Pass an IANA time zone (for example \"Asia/Karachi\") " +
        "when the user names a city, country or zone; convert the place to its IANA name first. " +
        "Without a time zone the answer is in UTC, because this server cannot know the user's location.",
      inputSchema: GetTimeInput,
      outputSchema: GetTimeOutput,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false, // the answer changes every second
        openWorldHint: false,
      },
    },
    async ({ timezone }) => {
      const timeZone = timezone ?? "UTC";
      const now = new Date();
      const localTime = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        dateStyle: "full",
        timeStyle: "long",
      }).format(now);

      const output = { timezone: timeZone, iso: now.toISOString(), localTime };
      return {
        content: [{ type: "text", text: `Current time in ${timeZone}: ${localTime}.` }],
        structuredContent: output,
      };
    },
  );
}
