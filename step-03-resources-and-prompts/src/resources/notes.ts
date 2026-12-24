import {
  type McpServer,
  ProtocolError,
  ProtocolErrorCode,
  type ResourceLink,
  ResourceNotFoundError,
  ResourceTemplate,
} from "@modelcontextprotocol/server";
import { ToolInputError } from "../errors";
import { NoteId, type NoteSummary } from "../notes/schema";
import { getNote, listNotes } from "../notes/store";

/** How many notes one resources/list page holds, the same cap as list_notes. */
export const RESOURCE_PAGE_SIZE = 50;

export const noteUri = (id: string) => `note://${id}`;

/**
 * A resource_link for a tool result: it points at the note's resource without
 * repeating its text, so a host can offer to attach the note.
 */
export function noteLink(note: Pick<NoteSummary, "id" | "title" | "category">): ResourceLink {
  return {
    type: "resource_link",
    uri: noteUri(note.id),
    name: note.id,
    title: note.title,
    description: `The ${note.category} note "${note.title}" as an attachable resource.`,
    mimeType: "text/plain",
  };
}

/**
 * Publishes every note as a resource at note://{id}.
 *
 * A resource is chosen by the app or the user (attached from a menu), not by
 * the model, and reading one changes nothing. The same notes stay reachable
 * through the tools, for clients that don't show resources.
 */
export function registerNoteResources(server: McpServer, kv: KVNamespace): void {
  server.registerResource(
    "note",
    // `list: undefined` because the SDK's template listing can't page: it drops
    // the cursor. resources/list is answered by the handler below instead.
    new ResourceTemplate("note://{id}", { list: undefined }),
    {
      title: "Note",
      description: "One saved note: its title, category, creation time and full text.",
      mimeType: "text/plain",
    },
    async (uri, { id }) => {
      // Validate the ID before touching KV: a URI is input from the client.
      const parsed = NoteId.safeParse(id);
      if (!parsed.success) {
        throw new ProtocolError(ProtocolErrorCode.InvalidParams, `${uri.href} is not a note URI. Use note://<id> with a note ID from resources/list or list_notes.`, { uri: uri.href });
      }
      const note = await readNote(kv, parsed.data, uri.href);
      return {
        contents: [
          {
            uri: noteUri(note.id),
            mimeType: "text/plain",
            text: `${note.title} [${note.category}], created ${note.createdAt}\n\n${note.body}`,
          },
        ],
      };
    },
  );

  // Replaces the SDK's resources/list handler so the list pages with a cursor.
  // A client that sees one page can still read any note through the template.
  server.server.setRequestHandler("resources/list", async (request) => {
    const cursor = request.params?.cursor;
    let page: Awaited<ReturnType<typeof listNotes>>;
    try {
      page = await listNotes(kv, RESOURCE_PAGE_SIZE, cursor);
    } catch (err) {
      if (err instanceof ToolInputError) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "That cursor is not valid or has expired. Call resources/list without a cursor to start again.");
      throw storeUnavailable("resources/list", err);
    }
    return {
      resources: page.notes.map((n) => ({
        uri: noteUri(n.id),
        name: n.id,
        title: n.title,
        description: `${n.category} note, created ${n.createdAt}`,
        mimeType: "text/plain",
        annotations: { lastModified: n.createdAt },
      })),
      ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
    };
  });
}

async function readNote(kv: KVNamespace, id: string, uri: string) {
  let note;
  try {
    note = await getNote(kv, id);
  } catch (err) {
    // A damaged note: its message says so, without the parser's details.
    if (err instanceof ToolInputError) throw new ProtocolError(ProtocolErrorCode.InternalError, err.message, { uri });
    throw storeUnavailable("resources/read", err);
  }
  // The spec requires an error, never empty contents, for a missing resource.
  if (!note) throw new ResourceNotFoundError(uri, `No note exists at ${uri}. It may have been deleted. Call resources/list for the current notes.`);
  return note;
}

/** Logs the real failure for us and gives the client no internal details. */
function storeUnavailable(method: string, err: unknown): ProtocolError {
  console.error(JSON.stringify({ event: "resource_error", method, error: err instanceof Error ? err.stack ?? err.message : String(err) }));
  return new ProtocolError(ProtocolErrorCode.InternalError, "The notes store could not be reached. Try again in a moment.");
}
