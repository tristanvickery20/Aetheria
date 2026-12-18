// A proxy can return an HTML startup/error page, including in Safari.
// Preserve authoritative JSON errors, but never display raw browser parser errors.
export async function readEntranceResponse(response: Response): Promise<Record<string, unknown>> {
  if ([502, 503, 504].includes(response.status)) {
    throw new Error("The realm is temporarily unavailable. It may be starting; please try again shortly.");
  }
  let value: unknown;
  try { value = await response.json(); }
  catch { throw new Error("The realm returned an unexpected response. Please try again shortly."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The realm returned an unexpected response. Please try again shortly.");
  }
  const data = value as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error :
    response.status === 429 ? "Too many attempts. Please wait before trying again." : "Request failed. Please try again.");
  return data;
}

export async function entranceFetch(input: RequestInfo | URL, init?: RequestInit) {
  let response: Response;
  try { response = await fetch(input, init); }
  catch { throw new Error("Could not reach the realm. Check your connection and try again."); }
  return readEntranceResponse(response);
}
