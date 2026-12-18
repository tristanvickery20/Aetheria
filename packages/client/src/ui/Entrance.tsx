import { useEffect, useState } from "react";
import ancientKingdom from "../assets/drak-entrance/ancient-kingdom.webp";
import "./Entrance.css";

export function EntranceBackdrop() {
  return <div className="entrance-backdrop" aria-hidden="true">
    <img src={ancientKingdom} alt="" fetchPriority="high" draggable={false} />
    <div className="entrance-mist" />
  </div>;
}

export function DrakBrand({ compact = false }: { compact?: boolean }) {
  return <div className={`entrance-brand${compact ? " entrance-brand-compact" : ""}`}>
    <span className="entrance-seal" aria-hidden="true"><span>✦</span></span>
    <h1><span>TALES OF</span><strong>DRAK</strong></h1>
  </div>;
}

// Adapted from World of ClaudeCraft src/ui/loading_slow_hint_core.ts
// (MIT; see docs/drak/CORE_02K_ENTRANCE.md for pinned source and license).
export const SLOW_CONNECTION_HINT_THRESHOLD_MS = 6_000;
export function shouldShowSlowConnectionHint(msSinceLastProgress: number,
  thresholdMs = SLOW_CONNECTION_HINT_THRESHOLD_MS): boolean {
  return msSinceLastProgress >= thresholdMs;
}

export function useSlowConnection(busy: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!busy) return;
    const started = Date.now();
    const timer = window.setTimeout(() => {
      setSlow(shouldShowSlowConnectionHint(Date.now() - started));
    }, SLOW_CONNECTION_HINT_THRESHOLD_MS + 50);
    return () => window.clearTimeout(timer);
  }, [busy]);
  return busy && slow;
}

type ServerStatus = "checking" | "ready" | "waiting" | "offline";

export function useEntranceServerStatus() {
  const [status, setStatus] = useState<ServerStatus>("checking");
  useEffect(() => {
    let stopped = false;
    let next: number | undefined;
    let controller: AbortController | undefined;
    async function probe() {
      if (stopped) return;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 8_000);
      try {
        if (!navigator.onLine) { setStatus("offline"); return; }
        const response = await fetch("/health", { cache: "no-store", signal: controller.signal });
        const json = response.ok ? await response.json() : null;
        if (!stopped) setStatus(json && typeof json.uptime === "number" ? "ready" : "waiting");
      } catch {
        if (!stopped) setStatus(navigator.onLine ? "waiting" : "offline");
      } finally {
        window.clearTimeout(timeout);
        if (!stopped) next = window.setTimeout(probe, 12_000);
      }
    }
    void probe();
    return () => { stopped = true; controller?.abort(); window.clearTimeout(next); };
  }, []);
  return status;
}

export function EntranceServerStatus({ status }: { status: ServerStatus }) {
  const messages: Record<ServerStatus, string> = {
    checking: "Checking realm connection…",
    ready: "Realm reachable",
    waiting: "Realm may be starting · checking again",
    offline: "Device offline · reconnect to continue",
  };
  return <div className="entrance-status" data-state={status} role="status">
    <span className="entrance-status-dot" aria-hidden="true" />
    {messages[status]}
  </div>;
}
