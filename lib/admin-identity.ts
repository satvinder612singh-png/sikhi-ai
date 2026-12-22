/**
 * Small pure helpers shared by the header, appearance settings and Samagam flyers. Kept in their own module so the
 * site-wide header does not pull the database and file-storage libraries into every page.
 *
 * Admin status is never decided from an email address in the browser; use the verified
 * server role (lib/verified-role-client.ts or useCurrentUserRole).
 */
export function normalizeFlyerTimestamp(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === "string") return value;
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

