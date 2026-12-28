import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// `cf build` and `cf deploy` run `vite build`. The Cloudflare plugin reads
// cloudflare.config.ts and writes Build Output to .cloudflare/output.
export default defineConfig({
  plugins: [cloudflare()],
});
