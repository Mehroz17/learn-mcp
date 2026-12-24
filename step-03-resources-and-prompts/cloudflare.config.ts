import { bindings, defineConfig } from "cf/config";
// Importing the entry module (rather than naming its path) lets cf type the
// Worker's exports, which the tests call through `exports.default`.
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    // Each step deploys as its own Worker, so earlier steps stay live while they are graded.
    name: "learn-mcp-step-03",
    // The day this step was created, in UTC. No nodejs_compat flag: Node.js
    // compatibility is on by default for compatibility dates from 2026-08-04.
    compatibilityDate: "2026-12-21",
    entrypoint,
    env: {
      // The notes store: the KV namespace learn-mcp-step-03-notes, created with
      // `cf kv namespaces create`. Local dev and tests use a local namespace instead.
      NOTES: bindings.kv({ id: "6007ad9ab7a64ce288d0047cd86fccbd" }),
    },
    observability: {
      enabled: true,
    },
  },
});
