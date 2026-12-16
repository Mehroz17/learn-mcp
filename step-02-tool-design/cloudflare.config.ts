import { bindings, defineConfig } from "cf/config";
// Importing the entry module (rather than naming its path) lets cf type the
// Worker's exports, which the tests call through `exports.default`.
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    // Each step deploys as its own Worker, so earlier steps stay live while they are graded.
    name: "learn-mcp-step-02",
    // The day this step was created, in UTC. No nodejs_compat flag: Node.js
    // compatibility is on by default for compatibility dates from 2026-08-04.
    compatibilityDate: "2026-12-16",
    entrypoint,
    env: {
      // The notes store: the KV namespace learn-mcp-step-02-notes, created with
      // `cf kv namespaces create`. Local dev and tests use a local namespace instead.
      NOTES: bindings.kv({ id: "8972de53cd3344dbaf72ccc4a38bd0a1" }),
    },
    observability: {
      enabled: true,
    },
  },
});
