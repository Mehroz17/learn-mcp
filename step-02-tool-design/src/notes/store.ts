import { ToolInputError } from "../errors";
import { Note, NoteSummary } from "./schema";

/**
 * Every note lives in Workers KV, never in the Worker's memory: any copy of
 * the Worker, in any location, may answer the next call, and only a shared
 * store is visible to all of them.
 *
 * Layout: one key per note, `note:<id>`, holding the whole note as JSON. The
 * summary (everything but the body) is also stored as the key's metadata, so
 * list_notes reads one KV list call instead of one get per note.
 */
const PREFIX = "note:";

const keyFor = (id: string) => `${PREFIX}${id}`;

export async function createNote(
  kv: KVNamespace,
  input: Pick<Note, "title" | "body" | "category">,
): Promise<Note> {
  const note: Note = {
    id: crypto.randomUUID(),
    title: input.title,
    body: input.body,
    category: input.category,
    createdAt: new Date().toISOString(),
  };
  const summary: NoteSummary = {
    id: note.id,
    title: note.title,
    category: note.category,
    createdAt: note.createdAt,
  };
  await kv.put(keyFor(note.id), JSON.stringify(note), { metadata: summary });
  return note;
}

/** The note, or null when no note has this ID. */
export async function getNote(kv: KVNamespace, id: string): Promise<Note | null> {
  const raw = await kv.get(keyFor(id));
  if (raw === null) return null;
  const parsed = Note.safeParse(parseJson(raw));
  if (!parsed.success) {
    console.error(JSON.stringify({ event: "damaged_note", id, issues: parsed.error.issues.length }));
    throw new ToolInputError(`Note ${id} exists but its stored data is damaged, so it can't be read. It can be removed with delete_note.`);
  }
  return parsed.data;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * One page of note summaries. KV returns keys in key order, which for random
 * UUIDs is not date order, so the page is sorted newest first; pages are not
 * sorted against each other.
 */
export async function listNotes(
  kv: KVNamespace,
  limit: number,
  cursor?: string,
): Promise<{ notes: NoteSummary[]; nextCursor: string | null }> {
  let page: KVNamespaceListResult<NoteSummary, string>;
  try {
    page = await kv.list<NoteSummary>({ prefix: PREFIX, limit, cursor });
  } catch (err) {
    // KV rejects a cursor it didn't issue or one that has expired.
    if (cursor) throw new ToolInputError("That cursor is not valid or has expired. Call list_notes without a cursor to start again from the first page.");
    throw err;
  }
  const notes = page.keys
    .map((key) => NoteSummary.safeParse(key.metadata))
    .filter((parsed) => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { notes, nextCursor: page.list_complete ? null : page.cursor };
}

/** Deletes the note. Returns false when no note had this ID. */
export async function deleteNote(kv: KVNamespace, id: string): Promise<boolean> {
  // KV's delete succeeds even for a missing key, so check first to report it.
  if ((await kv.get(keyFor(id))) === null) return false;
  await kv.delete(keyFor(id));
  return true;
}
