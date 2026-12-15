/** Start only after synchronous React effect replay has settled. */
export function deferWorldJoin(start: () => void): () => void {
  let cancelled = false;
  queueMicrotask(() => { if (!cancelled) start(); });
  return () => { cancelled = true; };
}
