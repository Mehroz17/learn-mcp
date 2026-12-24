import { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { registerCreateNote } from "./tools/create-note";
import { registerDeleteNote } from "./tools/delete-note";
import { registerGetNote } from "./tools/get-note";
import { registerListNotes } from "./tools/list-notes";
import { registerNoteResources } from "./resources/notes";
import { registerSummarizeNotes } from "./prompts/summarize-notes";

/**
 * The factory the MCP handler calls once for every request.
 *
 * It builds a brand-new McpServer each time, so nothing from one request
 * (arguments, results, who is calling) can leak into another. The notes live
 * in the NOTES KV namespace, never in a module-level variable, because the
 * next call may be answered by a different copy of this Worker.
 *
 * onNotesChanged is called after a note is created or deleted, so clients
 * listening for changes refresh their list of note resources.
 */
export function createServer(onNotesChanged: () => void = () => {}): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "0.1.0",
  });

  // `env` from cloudflare:workers holds the bindings declared in cloudflare.config.ts.
  registerListNotes(server, env.NOTES);
  registerGetNote(server, env.NOTES);
  registerCreateNote(server, env.NOTES, onNotesChanged);
  registerDeleteNote(server, env.NOTES, onNotesChanged);

  // Each note is also a resource at note://{id}, for the app or user to attach.
  registerNoteResources(server, env.NOTES);

  // One prompt, for the user to pick from a menu.
  registerSummarizeNotes(server);

  return server;
}
