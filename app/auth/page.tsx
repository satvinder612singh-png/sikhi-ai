import { redirect } from "next/navigation";
import { legacyDestination } from "@/lib/legacy-links";

// /auth was a second sign-in page; /login is the one now. Middleware normally redirects first; this page is the
// fallback and keeps every query parameter. The login page itself sanitises ?next=.
export default async function AuthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const val of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, val);
  redirect(legacyDestination("/auth", qs.toString()) || "/login");
}
