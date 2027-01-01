import { useEffect, useState } from "react";
import { App } from "@modelcontextprotocol/ext-apps";

type WidgetShellProps = {
  name: string;
  description: string;
};

export function WidgetShell({ name, description }: WidgetShellProps) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const app = new App({ name, version: "0.1.0" }, {}, { autoResize: true });
    void app.connect().then(() => setConnected(true));
  }, [name]);

  return (
    <main className="widget-shell" aria-live="polite">
      <p className="eyebrow">Stockroom MCP App</p>
      <h1>{name}</h1>
      <p>{description}</p>
      <p className="status">{connected ? "Connected to the host." : "Connecting to the host…"}</p>
    </main>
  );
}
