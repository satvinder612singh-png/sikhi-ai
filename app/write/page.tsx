import { redirect } from "next/navigation";
import { legacyDestination } from "@/lib/legacy-links";

// /write and /studio were the same page; /studio is the one address. Middleware normally redirects first; this
// page is the fallback and keeps every query parameter (including repeated ones). Studio permissions are unchanged.
export default async function WritePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(legacyDestination("/write", toSearch(await searchParams)) || "/studio");
}

function toSearch(sp: Record<string, string | string[] | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const val of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, val);
  return qs.toString();
}
