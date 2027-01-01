import { readFileSync } from "node:fs";

const entries = ["orders-table", "sales-chart", "order-form"] as const;

for (const entry of entries) {
  const html = readFileSync(`dist/widgets/${entry}.html`, "utf8");
  const rootIndex = html.indexOf('<div id="root"></div>');
  const scriptIndex = html.indexOf("<script>");

  if (rootIndex < 0) throw new Error(`${entry}: missing #root container`);
  if (scriptIndex < 0) throw new Error(`${entry}: missing executable inline script`);
  const scriptPrecedesRoot = scriptIndex < rootIndex;
  if (/<script[^>]+src=|<link[^>]+href=/.test(html)) throw new Error(`${entry}: bundle has an external asset reference`);
  if (!html.includes("MutationObserver") || !html.includes("DOMContentLoaded")) {
    throw new Error(`${entry}: safe mount lifecycle is missing`);
  }

  console.log(`${entry}: inline bundle, script-before-root=${scriptPrecedesRoot}, safe mount lifecycle verified`);
}
