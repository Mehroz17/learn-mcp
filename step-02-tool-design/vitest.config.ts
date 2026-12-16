import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Runs the tests inside the real Workers runtime (workerd via Miniflare),
// using the same cloudflare.config.ts the Worker deploys with.
export default defineConfig({
  plugins: [cloudflareTest({ config: true })],
});
