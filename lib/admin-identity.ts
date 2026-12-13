/**
 * Small pure helpers shared by the header, appearance settings and Samagam flyers. Kept in their own module so the
 * site-wide header does not pull the database and file-storage libraries into every page.
 */
export function isOfficialAdminEmail(email?: string | null): boolean {
  const lower = (email || "").trim().toLowerCase();
  if (!lower) return false;
  const rawConfigured = (
    process.env.NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL || ""
  ).trim();
  const list = rawConfigured
    ? rawConfigured
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : ["satvinder612singh@gmail.com", "student1313@learnsikhi.com"];
  return list.includes(lower);
}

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

