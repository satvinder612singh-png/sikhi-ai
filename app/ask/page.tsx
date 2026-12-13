import { cookies, headers } from "next/headers";
import { isVisitorPreviewRequest } from "@/lib/visitor-preview";
import { redirect } from "next/navigation";
import AskPage from "@/components/ask/ask-page";

/**
 * /ask needs a signed-in member. Gate (moved here from middleware): without a session cookie the visitor is sent
 * to sign in and brought back afterwards.
 * - A relative redirect keeps the exact host the visitor used (a middleware redirect in Next.js rewrites
 *   127.0.0.1 to localhost, another origin, which drops the sign-in cookie).
 * - Every query parameter is kept, including repeated ones.
 * - The return address is always built here from "/ask" itself, never from user input, so this cannot become an
 *   open redirect; /login sanitises ?next= again on its side.
 * Real verification of the session happens in the APIs /ask calls (firebase-admin), as before.
 */
export const dynamic = "force-dynamic";

export default async function AskGate({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Inside a phone/tablet visitor preview the page is shown as to a signed-out visitor.
  const visitorPreview = isVisitorPreviewRequest(await headers());
  const hasSession = !visitorPreview && Boolean((await cookies()).get("__session")?.value?.trim());
  if (!hasSession) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) for (const val of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, val);
    const back = qs.toString() ? `/ask?${qs.toString()}` : "/ask";
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }
  return <AskPage />;
}
