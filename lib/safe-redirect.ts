/**
 * Only allow same-site relative redirects, to prevent open-redirect abuse via
 * ?next=https://evil.example or ?next=//evil.example.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/") {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  // Never send someone back to a sign-in page after signing in (that would loop).
  const path = next.split(/[?#]/)[0].replace(/\/$/, "");
  if (path === "/login" || path === "/auth") return fallback;
  return next;
}
