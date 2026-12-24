import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// cf builds the Worker with Cloudflare's Vite plugin, which reads cloudflare.config.ts.
export default defineConfig({
  plugins: [cloudflare()],
});
