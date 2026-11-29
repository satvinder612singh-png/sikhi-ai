import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/ask"];
const FIREBASE_SESSION_COOKIE = "__session";

/**
 * Lightweight Edge middleware gating protected routes using the HTTP-only
 * Firebase `__session` cookie. Cryptographic verification is enforced inside
 * Node.js API routes and Server Components via `firebase-admin`.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  if (isProtected) {
    const hasSession = Boolean(
      request.cookies.get(FIREBASE_SESSION_COOKIE)?.value?.trim()
    );
    if (!hasSession) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  // Only run middleware on protected routes that require server-side auth gating.
  // Excludes all static assets and public routes (/, /sangat, /granths, /foundations,
  // /matriarchs, /games, /explore, /news, /sources, /articles/*, /u/*, /api/*).
  matcher: ["/ask/:path*"],
};
