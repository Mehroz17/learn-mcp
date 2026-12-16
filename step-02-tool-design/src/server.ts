import { McpServer } from "@modelcontextprotocol/server";
import { registerGetTime } from "./tools/get-time";
import { registerGreet } from "./tools/greet";

/**
 * The factory the MCP handler calls once for every request.
 *
 * It builds a brand-new McpServer each time, so nothing from one request
 * (arguments, results, who is calling) can leak into another. Anything that
 * must last between calls belongs in a store (KV, D1, Neon, a Durable Object),
 * never in a module-level variable.
 */
export function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.1.0",
  });

  registerGreet(server);
  registerGetTime(server);

  return server;
}
