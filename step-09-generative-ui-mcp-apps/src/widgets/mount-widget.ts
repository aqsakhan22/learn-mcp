/// <reference lib="dom" />

import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";

/** Mount safely when a host inserts or parses the widget document dynamically. */
export function mountWidget(render: () => ReactNode): void {
  let mounted = false;
  let observer: MutationObserver | undefined;

  const tryMount = (): void => {
    if (mounted) return;
    const container = document.getElementById("root");
    if (!container) return;

    mounted = true;
    observer?.disconnect();
    createRoot(container).render(render());
  };

  tryMount();
  if (mounted) return;

  document.addEventListener("DOMContentLoaded", tryMount, { once: true });
  observer = new MutationObserver(tryMount);
  observer.observe(document.documentElement ?? document, { childList: true, subtree: true });
}
