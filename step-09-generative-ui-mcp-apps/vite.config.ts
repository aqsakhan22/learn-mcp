import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const widgetModules = {
  "virtual:step09-widget-orders-table": "orders-table.html",
  "virtual:step09-widget-sales-chart": "sales-chart.html",
  "virtual:step09-widget-order-form": "order-form.html",
} as const;

function widgetResourceLoader() {
  const resolved = new Map<string, string>();
  return {
    name: "step09-widget-resource-loader",
    resolveId(source: string) {
      if (!source.startsWith("virtual:step09-widget-")) return undefined;
      const id = `\0${source}`;
      resolved.set(id, source);
      return id;
    },
    load(id: string) {
      const source = resolved.get(id);
      if (!source) return undefined;
      const fileName = widgetModules[source as keyof typeof widgetModules];
      if (!fileName) return undefined;
      const filePath = resolve(process.cwd(), "dist/widgets", fileName);
      return `export default ${JSON.stringify(readFileSync(filePath, "utf8"))};`;
    },
  };
}

// `cf build` and `cf deploy` run `vite build`. The Cloudflare plugin reads
// cloudflare.config.ts and writes Build Output to .cloudflare/output.
export default defineConfig({
  plugins: [widgetResourceLoader(), cloudflare()],
});
