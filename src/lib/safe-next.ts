/**
 * Only allow redirects back into this site. "next" comes from the URL, so an
 * unchecked value like "//evil.com" or "https://evil.com" would turn the login
 * flow into an open redirect.
 */
export function safeNext(next: string | null | undefined, fallback = "/dashboard") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
