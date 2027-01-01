/// <reference path="../vite-env.ts" />

import {
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";

import ordersTableHtml from "virtual:step09-widget-orders-table";
import salesChartHtml from "virtual:step09-widget-sales-chart";
import orderFormHtml from "virtual:step09-widget-order-form";

export const WIDGET_RESOURCES = {
  ordersTable: "ui://widgets/orders-table.html",
  salesChart: "ui://widgets/sales-chart.html",
  orderForm: "ui://widgets/order-form.html",
} as const;

function registerHtmlResource(
  server: McpServer,
  name: string,
  uri: string,
  html: string,
): void {
  registerAppResource(server, name, uri, {}, async () => ({
    contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: html }],
  }));
}

export function registerWidgetResources(server: McpServer): void {
  registerHtmlResource(server, "Orders table widget", WIDGET_RESOURCES.ordersTable, ordersTableHtml);
  registerHtmlResource(server, "Sales chart widget", WIDGET_RESOURCES.salesChart, salesChartHtml);
  registerHtmlResource(server, "Order form widget", WIDGET_RESOURCES.orderForm, orderFormHtml);
}
