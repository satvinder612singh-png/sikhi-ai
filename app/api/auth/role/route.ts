import { NextResponse } from "next/server";
import { getVerifiedUserWithRole, isAdminEmail } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

/**
 * The signed-in account's verified server role, for deciding which controls to show.
 * The browser never needs the Founder's address: it asks here instead. The response
 * contains no email, account id or other identifier.
 */
export async function GET(req: Request) {
  const r = await getVerifiedUserWithRole(req);
  const headers = { "Cache-Control": "no-store, max-age=0", Vary: "Cookie, Authorization" };
  if (!r.user) {
    return NextResponse.json(
      {
        ok: true,
        signedIn: false,
        role: "member",
        isFounder: false,
        isModerator: false,
        isPageEditor: false,
        canManageFlyers: false,
        canReviewEditorial: false,
        isRestricted: false,
        founderNeedsEmailVerification: false,
      },
      { headers }
    );
  }
  return NextResponse.json(
    {
      ok: true,
      signedIn: true,
      role: r.role,
      isFounder: r.isAdmin,
      isModerator: r.isModerator,
      isPageEditor: r.isPageEditor,
      canManageFlyers: r.canManageFlyers,
      canReviewEditorial: r.canReviewEditorial,
      isRestricted: r.isRestricted,
      // Tells only this account that it is a Founder account whose email is not yet verified.
      founderNeedsEmailVerification: !r.user.emailVerified && isAdminEmail(r.user.email),
    },
    { headers }
  );
}
