import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { Note, NoteBody, NoteCategory, NoteTitle } from "../notes/schema";
import { noteLink } from "../resources/notes";
import { safely } from "../errors";
import { createNote } from "../notes/store";

const CreateNoteInput = z.object({
  title: NoteTitle,
  body: NoteBody,
  category: NoteCategory.default("general"),
});

export function registerCreateNote(server: McpServer, kv: KVNamespace, onNotesChanged: () => void): void {
  server.registerTool(
    "create_note",
    {
      title: "Create a note",
      description:
        "Save a new note with a title, its text and a category. Returns the new note, including the ID " +
        "used to read or delete it later. Use this when the user asks to write down, save, record or remember something. " +
        "It always adds a new note; it cannot change an existing one.",
      inputSchema: CreateNoteInput,
      outputSchema: Note,
      annotations: {
        readOnlyHint: false, // it writes to KV
        destructiveHint: false, // it only adds; nothing is overwritten
        idempotentHint: false, // each call creates another note with a new ID
        openWorldHint: false,
      },
    },
    async (input) => safely("create_note", async () => {
      const note = await createNote(kv, input);
      // A new note means a new note:// resource: tell listening clients.
      onNotesChanged();
      return {
        content: [{ type: "text", text: `Created note "${note.title}" (id ${note.id}).` }, noteLink(note)],
        structuredContent: note,
      };
    }),
  );
}
