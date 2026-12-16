import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

/**
 * Created once, when the Worker starts. The handler holds only configuration
 * (the route) and the factory: it calls createServer() for every request, so
 * no request state lives here. Creating it once at module level also lets
 * later steps use its notify methods.
 */
const handler = createMcpHandler(createServer, { route: "/mcp" });

// Wrap the handler in an object with fetch(): the runtime treats a function
// default export as a WorkerEntrypoint class, so exporting it directly breaks.
export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
