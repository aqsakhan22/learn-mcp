import { build } from "vite";

for (const entry of ["orders-table", "sales-chart", "order-form"]) {
  process.env.WIDGET_ENTRY = entry;
  await build({ configFile: "vite.widgets.config.ts" });
}
