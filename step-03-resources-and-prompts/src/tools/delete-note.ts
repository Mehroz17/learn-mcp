import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { NoteId } from "../notes/schema";
import { safely, toolError } from "../errors";
import { deleteNote } from "../notes/store";

const DeleteNoteInput = z.object({ id: NoteId });

const DeleteNoteOutput = z.object({
  id: NoteId,
  deleted: z.literal(true).describe("Always true: the note is gone."),
});

export function registerDeleteNote(server: McpServer, kv: KVNamespace, onNotesChanged: () => void): void {
  server.registerTool(
    "delete_note",
    {
      title: "Delete a note",
      description:
        "Permanently delete one saved note by its ID. This cannot be undone. " +
        "Use this only when the user asks to delete or remove a specific note. " +
        "If you don't have the note's ID, use list_notes first to find it.",
      inputSchema: DeleteNoteInput,
      outputSchema: DeleteNoteOutput,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true, // the note is gone for good, so hosts should confirm first
        idempotentHint: true, // deleting the same note twice leaves the same end state
        openWorldHint: false,
      },
    },
    async ({ id }) => safely("delete_note", async () => {
      if (!(await deleteNote(kv, id))) {
        return toolError(`No note has the ID ${id}, so nothing was deleted. It may already be deleted, or the ID may be mistyped. Use list_notes to find valid note IDs.`);
      }
      // Only after a real delete: a missing note changed nothing.
      onNotesChanged();
      const output = { id, deleted: true as const };
      return { content: [{ type: "text", text: `Deleted note ${id}.` }], structuredContent: output };
    }),
  );
}
