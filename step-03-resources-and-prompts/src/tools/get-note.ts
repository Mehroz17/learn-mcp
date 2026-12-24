import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { Note, NoteId } from "../notes/schema";
import { noteLink } from "../resources/notes";
import { safely, toolError } from "../errors";
import { getNote } from "../notes/store";

const GetNoteInput = z.object({ id: NoteId });

export function registerGetNote(server: McpServer, kv: KVNamespace): void {
  server.registerTool(
    "get_note",
    {
      title: "Read a note",
      description:
        "Read one saved note in full, including its text, by its ID. " +
        "Use this when the user wants to open, read or quote a specific note. " +
        "If you don't have the note's ID, use list_notes first to find it.",
      inputSchema: GetNoteInput,
      outputSchema: Note,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => safely("get_note", async () => {
      const note = await getNote(kv, id);
      if (!note) {
        return toolError(`No note has the ID ${id}. It may have been deleted, or the ID may be mistyped. Use list_notes to find valid note IDs.`);
      }
      return {
        content: [
          { type: "text", text: `${note.title} [${note.category}], created ${note.createdAt}\n\n${note.body}` },
          noteLink(note),
        ],
        structuredContent: note,
      };
    }),
  );
}
