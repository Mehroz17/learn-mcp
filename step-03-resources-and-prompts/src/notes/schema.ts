import { z } from "zod";

// One Zod schema per shape: it gives the TypeScript type, the runtime check
// and the JSON Schema the client sees in tools/list.

/** The kinds of note a Stockroom sales team keeps. */
export const NoteCategory = z
  .enum(["general", "customer", "order", "supplier", "follow_up"], {
    error: "Category must be one of: general, customer, order, supplier, follow_up.",
  })
  .describe(
    "What the note is about: general, customer (a buyer or account), order, " +
      "supplier, or follow_up (something to do later).",
  );
export type NoteCategory = z.infer<typeof NoteCategory>;

export const NoteId = z
  .uuid({
    error: "A note ID is required: a UUID exactly as returned by list_notes or create_note. Call list_notes to find it.",
  })
  .describe("The note's ID, a UUID such as \"3f2b8c1e-7a4d-4e9b-9c2a-1d5e6f7a8b9c\", as returned by list_notes or create_note.");

export const NoteTitle = z
  .string({ error: "A title is required: a short text of at most 120 characters." })
  .trim()
  .min(1, "Title must not be empty.")
  .max(120, "Title must be 120 characters or fewer. Shorten it and put the detail in the body.")
  .describe("A short title, at most 120 characters, for example \"Call Ali Traders about the late order\".");

export const NoteBody = z
  .string({ error: "A body is required: the note's text, at most 5,000 characters." })
  .trim()
  .min(1, "Body must not be empty.")
  .max(5000, "Body must be 5,000 characters or fewer. Shorten it, or split it into several notes.")
  .describe("The full text of the note, at most 5,000 characters.");

/** A whole note, as stored in KV and returned by get_note and create_note. */
export const Note = z.object({
  id: NoteId,
  title: z.string().describe("The note's title."),
  body: z.string().describe("The note's full text."),
  category: NoteCategory,
  createdAt: z.iso.datetime().describe("When the note was created, in ISO 8601 (UTC)."),
});
export type Note = z.infer<typeof Note>;

/** What list_notes returns per note: everything except the body. */
export const NoteSummary = Note.omit({ body: true });
export type NoteSummary = z.infer<typeof NoteSummary>;
