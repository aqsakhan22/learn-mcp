import { useEffect, useRef, useState } from "react";
import { App, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import "./widget.css";
import { mountWidget } from "./mount-widget";

type Order = {
  orderId: string;
  orderDate: string;
  customerId: string;
  customerName: string;
  itemCount: number;
  total: string;
};

type OrdersPage = {
  orders: Order[];
  pageSize: number;
  returned: number;
  hasMore: boolean;
  truncated: boolean;
  nextCursor: string | null;
};

type ToolResult = {
  isError?: boolean;
  structuredContent?: unknown;
  content?: Array<{ type: string; text?: string }>;
};

type ListOrdersArguments = {
  from?: string;
  to?: string;
  customerId?: string;
  productId?: string;
  pageSize?: number;
  cursor?: string;
};

function textFromResult(result: ToolResult): string {
  return result.content?.find((block) => block.type === "text")?.text ?? "The orders request failed.";
}

function isOrdersPage(value: unknown): value is OrdersPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Partial<OrdersPage>;
  return Array.isArray(page.orders)
    && typeof page.pageSize === "number"
    && typeof page.returned === "number"
    && typeof page.hasMore === "boolean"
    && typeof page.truncated === "boolean"
    && (typeof page.nextCursor === "string" || page.nextCursor === null)
    && page.orders.every((order) => {
      if (!order || typeof order !== "object") return false;
      const row = order as Partial<Order>;
      return typeof row.orderId === "string"
        && typeof row.orderDate === "string"
        && typeof row.customerId === "string"
        && typeof row.customerName === "string"
        && typeof row.itemCount === "number"
        && typeof row.total === "string";
    });
}

function parseResult(result: ToolResult): OrdersPage {
  if (result.isError) throw new Error(textFromResult(result));
  if (isOrdersPage(result.structuredContent)) return result.structuredContent;

  const text = textFromResult(result);
  try {
    const parsed: unknown = JSON.parse(text);
    if (isOrdersPage(parsed)) return parsed;
  } catch {
    // The text fallback is intentionally handled below.
  }
  throw new Error("The orders response had an unexpected shape.");
}

function mergePages(current: OrdersPage | null, next: OrdersPage): OrdersPage {
  if (!current) return next;
  return {
    ...next,
    orders: [...current.orders, ...next.orders],
    returned: current.returned + next.returned,
  };
}

function OrdersTable() {
  const appRef = useRef<App | null>(null);
  const baseArgumentsRef = useRef<ListOrdersArguments>({});
  const [page, setPage] = useState<OrdersPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const app = new App({ name: "OrdersTable", version: "0.1.0" }, {}, { autoResize: true });
    appRef.current = app;

    app.ontoolinput = ({ arguments: input }) => {
      if (!input || typeof input !== "object") return;
      const args = input as ListOrdersArguments;
      const { cursor: _cursor, ...filters } = args;
      baseArgumentsRef.current = filters;
    };

    const applyHostContext = (context: { theme?: string; styles?: { variables?: Record<string, string | undefined> } }) => {
      document.documentElement.classList.toggle("dark", context.theme === "dark");
      if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
    };
    app.onhostcontextchanged = applyHostContext;

    app.ontoolresult = (result) => {
      try {
        setPage(parseResult(result));
        setError(null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to display the orders.");
      } finally {
        setLoading(false);
      }
    };

    void app.connect()
      .then(() => applyHostContext(app.getHostContext() ?? {}))
      .catch((cause) => {
        setLoading(false);
        setError(cause instanceof Error ? cause.message : "Unable to connect to the MCP host.");
      });
  }, []);

  async function loadNextPage() {
    if (!page?.nextCursor || !appRef.current || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await appRef.current.callServerTool({
        name: "list_orders",
        arguments: { ...baseArgumentsRef.current, pageSize: page.pageSize, cursor: page.nextCursor },
      });
      setPage((current) => mergePages(current, parseResult(result)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the next page of orders.");
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading) return <main className="widget-shell" aria-live="polite"><p>Loading orders…</p></main>;
  if (error && !page) return <main className="widget-shell error-state" role="alert"><h1>Orders</h1><p>{error}</p></main>;
  if (!page || page.orders.length === 0) return <main className="widget-shell" aria-live="polite"><h1>Orders</h1><p>No orders matched the selected filters.</p></main>;

  return (
    <main className="widget-shell" aria-live="polite">
      <div className="widget-heading">
        <div>
          <p className="eyebrow">Stockroom MCP App</p>
          <h1>Orders</h1>
        </div>
        <p className="status">Showing {page.returned} order{page.returned === 1 ? "" : "s"}</p>
      </div>
      {error && <p className="error-state" role="alert">{error}</p>}
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Orders returned for the authenticated company</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Customer</th><th scope="col">Items</th><th scope="col">Total</th></tr></thead>
          <tbody>
            {page.orders.map((order) => (
              <tr key={order.orderId}>
                <td>{order.orderDate}</td>
                <td>{order.customerName}</td>
                <td>{order.itemCount}</td>
                <td>{order.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pagination" aria-live="polite">
        <p className="status">{page.truncated ? "More results are available." : "End of results."}</p>
        {page.hasMore && page.nextCursor && (
          <button type="button" onClick={() => void loadNextPage()} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        )}
      </div>
    </main>
  );
}

mountWidget(() => <OrdersTable />);
