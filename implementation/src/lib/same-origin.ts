const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** No form of the application sends more; larger bodies are refused (413). */
export const MAX_API_BODY_BYTES = 256 * 1024;

/** Whether a change announces a body larger than the API accepts. */
export function isTooLarge(request: { method: string; headers: Headers }) {
  if (SAFE_METHODS.has(request.method)) return false;
  const length = Number(request.headers.get("content-length") ?? 0);
  return length > MAX_API_BODY_BYTES;
}

/**
 * Refuses changes sent from another site (CSRF). Browsers always tell where a
 * request comes from: Sec-Fetch-Site, or at least Origin for a POST.
 * Requests without either come from tools, not from a page a user visited.
 */
export function isCrossSiteWrite(request: {
  method: string;
  headers: Headers;
  nextUrl: { host: string };
}) {
  if (SAFE_METHODS.has(request.method)) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== request.nextUrl.host;
  } catch {
    return true;
  }
}
