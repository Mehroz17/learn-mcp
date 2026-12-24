import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

/**
 * Builds the MCP handler: the route and the server factory, which it calls
 * once for every request, so no request state lives in it.
 *
 * The handler also owns the notifier. handler.notify.resourcesChanged() sends
 * notifications/resources/list_changed to every subscriptions/listen stream
 * open on this same handler. Streams held by other copies of the Worker
 * don't hear it (see NOTES.md).
 */
export function createNotesHandler() {
  const handler = createMcpHandler(
    () => createServer(() => handler.notify.resourcesChanged()),
    { route: "/mcp" },
  );
  return handler;
}
