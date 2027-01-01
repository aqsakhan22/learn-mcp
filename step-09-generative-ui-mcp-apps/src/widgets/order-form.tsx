import { FormEvent, useEffect, useRef, useState } from "react";
import { App, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import "./widget.css";
import { mountWidget } from "./mount-widget";

type ItemDraft = { productId: string; quantity: string };
type ToolResult = { isError?: boolean; structuredContent?: unknown; content?: Array<{ type: string; text?: string }> };
type OrderResult = { orderId: string; orderDate: string; total: string };

function resultText(result: ToolResult): string {
  return result.content?.find((block) => block.type === "text")?.text ?? "The order could not be created.";
}

function isOrderResult(value: unknown): value is OrderResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<OrderResult>;
  return typeof result.orderId === "string" && typeof result.orderDate === "string" && typeof result.total === "string";
}

function OrderForm() {
  const appRef = useRef<App | null>(null);
  const submittingRef = useRef(false);
  const [customerId, setCustomerId] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([{ productId: "", quantity: "1" }]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<OrderResult | null>(null);

  useEffect(() => {
    const app = new App({ name: "OrderForm", version: "0.1.0" }, {}, { autoResize: true });
    appRef.current = app;
    app.ontoolinput = ({ arguments: input }) => {
      if (!input || typeof input !== "object") return;
      const args = input as { customerId?: unknown; items?: unknown };
      if (typeof args.customerId === "string") setCustomerId(args.customerId);
      if (Array.isArray(args.items)) {
        const drafts = args.items.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const value = item as { productId?: unknown; quantity?: unknown };
          return typeof value.productId === "string" && typeof value.quantity === "number"
            ? [{ productId: value.productId, quantity: String(value.quantity) }]
            : [];
        });
        if (drafts.length > 0) setItems(drafts);
      }
    };
    const applyHostContext = (context: { theme?: string; styles?: { variables?: Record<string, string | undefined> } }) => {
      document.documentElement.classList.toggle("dark", context.theme === "dark");
      if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
    };
    app.onhostcontextchanged = applyHostContext;
    void app.connect().then(() => applyHostContext(app.getHostContext() ?? {})).catch(() => setError("Unable to connect to the MCP host."));
  }, []);

  function updateItem(index: number, field: keyof ItemDraft, value: string) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || !appRef.current) return;
    setError(null);
    setSuccess(null);
    const trimmedCustomerId = customerId.trim();
    if (!trimmedCustomerId) return setError("Customer ID is required.");
    if (items.length === 0 || items.length > 50) return setError("Add between 1 and 50 products.");
    const productIds = items.map((item) => item.productId.trim());
    if (productIds.some((productId) => productId.length === 0)) return setError("Every item needs a product ID.");
    if (new Set(productIds).size !== productIds.length) return setError("Each product may appear only once.");
    const quantities = items.map((item) => Number(item.quantity));
    if (quantities.some((quantity) => !Number.isInteger(quantity) || quantity <= 0 || quantity > 100_000)) {
      return setError("Quantities must be positive whole numbers no greater than 100,000.");
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await appRef.current.callServerTool({
        name: "create_order",
        arguments: {
          customerId: trimmedCustomerId,
          items: productIds.map((productId, index) => ({ productId, quantity: quantities[index] })),
        },
      }) as ToolResult;
      if (result.isError) throw new Error(resultText(result));
      const order = isOrderResult(result.structuredContent) ? result.structuredContent : (() => {
        try { const parsed: unknown = JSON.parse(resultText(result)); return isOrderResult(parsed) ? parsed : null; } catch { return null; }
      })();
      if (!order) throw new Error("The server did not confirm a committed order.");
      setSuccess(order);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The order could not be created.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="widget-shell" aria-live="polite">
      <p className="eyebrow">Stockroom MCP App</p>
      <h1>Create order</h1>
      <p className="status">Prices are retrieved and validated by the server after you submit.</p>
      {error && <p className="error-state" role="alert">{error}</p>}
      {success && <p className="success-state" role="status">Order {success.orderId} was committed for {success.total} on {success.orderDate}.</p>}
      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="customer-id">Customer ID</label>
        <input id="customer-id" value={customerId} onChange={(event) => setCustomerId(event.target.value)} required />
        <fieldset>
          <legend>Products</legend>
          {items.map((item, index) => <div className="form-row" key={index}>
            <label htmlFor={`product-${index}`}>Product ID</label>
            <input id={`product-${index}`} value={item.productId} onChange={(event) => updateItem(index, "productId", event.target.value)} required />
            <label htmlFor={`quantity-${index}`}>Quantity</label>
            <input id={`quantity-${index}`} inputMode="numeric" type="number" min="1" max="100000" step="1" value={item.quantity} onChange={(event) => updateItem(index, "quantity", event.target.value)} required />
            {items.length > 1 && <button type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>}
          </div>)}
          {items.length < 50 && <button type="button" onClick={() => setItems((current) => [...current, { productId: "", quantity: "1" }])}>Add product</button>}
        </fieldset>
        <button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit order"}</button>
      </form>
    </main>
  );
}

mountWidget(() => <OrderForm />);
