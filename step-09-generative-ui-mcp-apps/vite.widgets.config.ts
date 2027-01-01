import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function inlineWidgetAssets(): Plugin {
  return {
    name: "inline-widget-assets",
    writeBundle() {
      const entry = process.env.WIDGET_ENTRY ?? "orders-table";
      const outputDir = resolve("dist/widgets");
      const sourcePath = resolve(outputDir, "src/widgets/entries", `${entry}.html`);
      if (!existsSync(sourcePath)) throw new Error(`Widget build did not emit ${sourcePath}`);

      let html = readFileSync(sourcePath, "utf8");
      const remove = new Set<string>();
      const inlineFile = (reference: string) => {
        const assetPath = resolve(dirname(sourcePath), reference);
        if (!existsSync(assetPath)) return undefined;
        remove.add(assetPath);
        return readFileSync(assetPath, "utf8");
      };

      html = html.replace(/<script[^>]+src="([^"]+)"[^>]*><\/script>/g, (tag, reference: string) => {
        const source = inlineFile(reference);
        return source === undefined ? tag : `<script>${source}</script>`;
      });
      html = html.replace(/<link[^>]+href="([^"]+\.css)"[^>]*>/g, (tag, reference: string) => {
        const source = inlineFile(reference);
        return source === undefined ? tag : `<style>${source}</style>`;
      });

      const destination = resolve(outputDir, `${entry}.html`);
      writeFileSync(destination, html);
      unlinkSync(sourcePath);
      for (const filePath of remove) unlinkSync(filePath);
    },
  };
}

export default defineConfig({
  root: ".",
  base: "./",
  plugins: [react(), inlineWidgetAssets()],
  build: {
    outDir: "dist/widgets",
    emptyOutDir: process.env.WIDGET_ENTRY === "orders-table",
    assetsInlineLimit: Infinity,
    rollupOptions: {
      input: resolve(__dirname, `src/widgets/entries/${process.env.WIDGET_ENTRY ?? "orders-table"}.html`),
      output: { inlineDynamicImports: true },
    },
  },
});
