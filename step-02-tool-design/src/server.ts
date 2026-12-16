import { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { registerCreateNote } from "./tools/create-note";
import { registerDeleteNote } from "./tools/delete-note";
import { registerGetNote } from "./tools/get-note";
import { registerListNotes } from "./tools/list-notes";

/**
 * The factory the MCP handler calls once for every request.
 *
 * It builds a brand-new McpServer each time, so nothing from one request
 * (arguments, results, who is calling) can leak into another. The notes live
 * in the NOTES KV namespace, never in a module-level variable, because the
 * next call may be answered by a different copy of this Worker.
 */
export function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.1.0",
  });

  // `env` from cloudflare:workers holds the bindings declared in cloudflare.config.ts.
  registerListNotes(server, env.NOTES);
  registerGetNote(server, env.NOTES);
  registerCreateNote(server, env.NOTES);
  registerDeleteNote(server, env.NOTES);

  return server;
}
