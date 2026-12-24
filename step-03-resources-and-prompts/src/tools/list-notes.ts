import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { NoteCategory, NoteSummary } from "../notes/schema";
import { safely } from "../errors";
import { listNotes } from "../notes/store";

const ListNotesInput = z.object({
  limit: z
    .number({ error: "limit must be a whole number from 1 to 50." })
    .int("limit must be a whole number from 1 to 50.")
    .min(1, "limit must be at least 1.")
    .max(50, "limit can be at most 50. To see more notes, page through them with nextCursor.")
    .default(20)
    .describe("How many notes to return, 1 to 50. Defaults to 20."),
  cursor: z
    .string({ error: "cursor must be the nextCursor text from a previous list_notes result." })
    .min(1, "cursor must not be empty. Leave it out to get the first page.")
    .max(1024, "cursor is too long to be a nextCursor from list_notes. Leave it out to start from the first page.")
    .optional()
    .describe("Leave this out for the first page. To get the next page, pass the nextCursor from the previous list_notes result."),
  category: NoteCategory.optional().describe(
    "Only list notes in this category: general, customer, order, supplier or follow_up. Leave it out for all notes. " +
      "Keep the same category when you pass a nextCursor.",
  ),
});

const ListNotesOutput = z.object({
  notes: z.array(NoteSummary).describe("The notes on this page, newest first, without their full text."),
  nextCursor: z
    .string()
    .nullable()
    .describe("Pass this as cursor to get the next page; null when there are no more notes."),
});

export function registerListNotes(server: McpServer, kv: KVNamespace): void {
  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List the saved notes, showing each note's ID, title, category and creation time, but not its full text. " +
        "Use this when the user wants to see, browse or find their notes, or when you need a note's ID " +
        "for get_note or delete_note. Pass a category to list only, for example, customer notes. " +
        "To read one note's full text, use get_note.",
      inputSchema: ListNotesInput,
      outputSchema: ListNotesOutput,
      annotations: {
        readOnlyHint: true, // changes nothing
        destructiveHint: false,
        idempotentHint: true, // the same call gives the same page while the notes don't change
        openWorldHint: false, // reads only this server's own KV namespace
      },
    },
    async ({ limit, cursor, category }) => safely("list_notes", async () => {
      const output = await listNotes(kv, limit, cursor, category);
      const lines = output.notes.map((n) => `- ${n.title} [${n.category}] (id ${n.id}, ${n.createdAt})`);
      const text =
        output.notes.length === 0
          ? cursor
            ? "No more notes after this cursor. Call list_notes without a cursor to start from the first page."
            : category
              ? `There are no ${category} notes. Call list_notes without a category to see all notes.`
              : "There are no notes yet. Use create_note to add one."
          : `${output.notes.length} note(s):\n${lines.join("\n")}` +
            (output.nextCursor ? "\nMore notes exist: call list_notes again with the nextCursor." : "");
      return { content: [{ type: "text", text }], structuredContent: output };
    }),
  );
}
