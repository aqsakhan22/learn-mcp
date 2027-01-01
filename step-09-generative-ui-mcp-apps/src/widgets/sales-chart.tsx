import { useEffect, useState } from "react";
import { App, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import "./widget.css";
import { mountWidget } from "./mount-widget";

type SummaryRow = {
  key: string;
  label: string;
  orders: number;
  units: number;
  total: string;
};

type SalesSummary = {
  groupBy: "month" | "product" | "customer";
  rows: SummaryRow[];
  limit: number;
  returned: number;
  truncated: boolean;
};

type ToolResult = {
  isError?: boolean;
  structuredContent?: unknown;
  content?: Array<{ type: string; text?: string }>;
};

function resultText(result: ToolResult): string {
  return result.content?.find((block) => block.type === "text")?.text ?? "The sales summary request failed.";
}

function isSummary(value: unknown): value is SalesSummary {
  if (!value || typeof value !== "object") return false;
  const summary = value as Partial<SalesSummary>;
  return (summary.groupBy === "month" || summary.groupBy === "product" || summary.groupBy === "customer")
    && Array.isArray(summary.rows)
    && typeof summary.limit === "number"
    && typeof summary.returned === "number"
    && typeof summary.truncated === "boolean"
    && summary.rows.every((row) => {
      if (!row || typeof row !== "object") return false;
      const item = row as Partial<SummaryRow>;
      return typeof item.key === "string" && typeof item.label === "string"
        && typeof item.orders === "number" && typeof item.units === "number"
        && typeof item.total === "string";
    });
}

function parseSummary(result: ToolResult): SalesSummary {
  if (result.isError) throw new Error(resultText(result));
  if (isSummary(result.structuredContent)) return result.structuredContent;
  try {
    const parsed: unknown = JSON.parse(resultText(result));
    if (isSummary(parsed)) return parsed;
  } catch {
    // Preserve the useful error below when a host supplies non-JSON text.
  }
  throw new Error("The sales summary response had an unexpected shape.");
}

function SalesChart() {
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const app = new App({ name: "SalesChart", version: "0.1.0" }, {}, { autoResize: true });
    const applyHostContext = (context: { theme?: string; styles?: { variables?: Record<string, string | undefined> } }) => {
      document.documentElement.classList.toggle("dark", context.theme === "dark");
      if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
    };
    app.onhostcontextchanged = applyHostContext;
    app.ontoolresult = (result) => {
      try {
        setSummary(parseSummary(result));
        setError(null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to display the sales summary.");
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

  if (loading) return <main className="widget-shell" aria-live="polite"><p>Loading sales summary…</p></main>;
  if (error) return <main className="widget-shell error-state" role="alert"><h1>Sales summary</h1><p>{error}</p></main>;
  if (!summary || summary.rows.length === 0) return <main className="widget-shell" aria-live="polite"><h1>Sales summary</h1><p>No sales matched the selected grouping or filters.</p></main>;

  const largestTotal = Math.max(...summary.rows.map((row) => Number(row.total) || 0), 1);
  const groupingLabel = summary.groupBy === "month" ? "month" : summary.groupBy;
  return (
    <main className="widget-shell" aria-live="polite">
      <div className="widget-heading">
        <div><p className="eyebrow">Stockroom MCP App</p><h1>Sales by {groupingLabel}</h1></div>
        <p className="status">{summary.returned} group{summary.returned === 1 ? "" : "s"}</p>
      </div>
      {summary.truncated && <p className="status">Showing the first {summary.limit} groups.</p>}
      <div className="chart" role="img" aria-label={`Sales totals by ${groupingLabel}`}>
        {summary.rows.map((row) => (
          <div className="chart-row" key={row.key}>
            <span className="chart-label">{row.label}</span>
            <span className="chart-track"><span className="chart-bar" style={{ width: `${Math.max((Number(row.total) || 0) / largestTotal * 100, 2)}%` }} /></span>
            <span className="chart-value">{row.total}</span>
          </div>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <caption>Sales summary data table</caption>
          <thead><tr><th scope="col">{groupingLabel}</th><th scope="col">Orders</th><th scope="col">Units</th><th scope="col">Total</th></tr></thead>
          <tbody>{summary.rows.map((row) => <tr key={`${row.key}-table`}><td>{row.label}</td><td>{row.orders}</td><td>{row.units}</td><td>{row.total}</td></tr>)}</tbody>
        </table>
      </div>
    </main>
  );
}

mountWidget(() => <SalesChart />);
