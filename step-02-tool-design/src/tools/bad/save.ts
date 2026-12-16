/**
 * A DELIBERATELY BAD version of create_note, kept only for comparison
 * (see TOOL-DESIGN-COMPARISON.md). It is NOT registered in src/server.ts, so
 * no client ever sees it. Don't copy anything from this file.
 *
 * Each problem is marked with BAD so it is easy to compare with
 * src/tools/create-note.ts.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// BAD: every field is an optional, unbounded string with no .describe().
// The model must guess what "data" and "type" mean, which "type" values exist,
// and whether anything is required. "x" does nothing at all.
const SaveInput = z.object({
  data: z.string().optional(),
  type: z.string().optional(),
  x: z.string().optional(),
});

export function registerBadSave(server: McpServer, kv: KVNamespace): void {
  server.registerTool(
    // BAD: a vague name. "save" could mean a note, a file, a setting or an
    // order, and it shares no words with "note", which users actually say.
    "save",
    {
      // BAD: no title, no description, no outputSchema and no annotations.
      // Hosts must assume it may destroy data and reach the outside world.
      inputSchema: SaveInput,
    },
    async ({ data, type }) => {
      // BAD: nothing stops an empty or huge note, or a made-up type.
      // BAD: a KV failure throws, so the model sees a raw exception.
      await kv.put(`note:${crypto.randomUUID()}`, JSON.stringify({ data, type }));
      // BAD: "ok" with no ID, so the model can't read or delete what it made.
      return { content: [{ type: "text", text: "ok" }] };
    },
  );
}
