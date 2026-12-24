import { createNotesHandler } from "./handler";

/**
 * Created once, when the Worker starts, so every request this copy of the
 * Worker answers shares one handler and one notifier. Data never lives here:
 * the notes are in KV.
 */
const handler = createNotesHandler();

// Wrap the handler in an object with fetch(): the runtime treats a function
// default export as a WorkerEntrypoint class, so exporting it directly breaks.
export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
