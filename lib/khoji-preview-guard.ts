/**
 * Independent HMAC-SHA256 server-side access guard for the Khoji Phase 1 private preview (/khoji-preview).
 *
 * Security boundaries (ported from Version A into canonical Phase 1):
 * - Does NOT consult LEARNSIKHI_ENABLE_HOME_PREVIEW.
 * - Fails closed when LEARNSIKHI_KHOJI_PREVIEW_ENABLED !== "1".
 * - Fails closed when LEARNSIKHI_KHOJI_PREVIEW_TOKEN is missing or shorter than 16 chars.
 * - Fails closed on hosted environments (K_SERVICE / FIREBASE_APP_HOSTING) unless explicitly
 *   opted in AND accompanied by a verified Founder Firebase session cookie.
 * - Uses HMAC-SHA256 + crypto.timingSafeEqual for session cookies and tokens.
 */

import crypto from "node:crypto";
import type { NextRequest } from "next/server";

export const KHOJI_PREVIEW_COOKIE_NAME = "learnsikhi_khoji_preview_session";
export const KHOJI_PREVIEW_HEADER = "x-khoji-preview-token";
const MIN_TOKEN_LENGTH = 16;
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface KhojiPreviewAccessResult {
  enabled: boolean;
  authorized: boolean;
  mode: "disabled" | "unauthorized" | "token" | "cookie" | "founder-session" | "staff-session";
  actor?: string;
  reason?: string;
}

function getConfiguredToken(): string | null {
  const token = (process.env.LEARNSIKHI_KHOJI_PREVIEW_TOKEN || "").trim();
  if (token.length < MIN_TOKEN_LENGTH) return null;
  return token;
}

function isHostedEnvironment(): boolean {
  return Boolean(process.env.K_SERVICE || process.env.FIREBASE_APP_HOSTING);
}

export function isKhojiPreviewEnabled(): boolean {
  if (process.env.LEARNSIKHI_KHOJI_PREVIEW_ENABLED !== "1") {
    return false;
  }
  if (isHostedEnvironment() && process.env.LEARNSIKHI_KHOJI_PREVIEW_ALLOW_HOSTED !== "1") {
    return false;
  }
  return getConfiguredToken() !== null;
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signKhojiPreviewSession(nowSeconds = Math.floor(Date.now() / 1000)): string {
  const token = getConfiguredToken();
  if (!token) {
    throw new Error("LEARNSIKHI_KHOJI_PREVIEW_TOKEN is not configured or too short.");
  }
  const exp = nowSeconds + SESSION_TTL_SECONDS;
  const payload = `khoji-v1.${exp}`;
  const sig = crypto.createHmac("sha256", token).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyKhojiPreviewSession(
  cookieValue: string | undefined | null,
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  if (!cookieValue) return false;
  const token = getConfiguredToken();
  if (!token) return false;
  const parts = cookieValue.split(".");
  if (parts.length !== 3 || parts[0] !== "khoji-v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < nowSeconds) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto.createHmac("sha256", token).update(payload).digest("base64url");
  return timingSafeMatch(parts[2], expectedSig);
}

export function verifyKhojiPreviewToken(candidate: string | undefined | null): boolean {
  if (!candidate) return false;
  const configured = getConfiguredToken();
  if (!configured) return false;
  return timingSafeMatch(candidate.trim(), configured);
}

async function verifyFounderSessionCookie(
  firebaseSessionCookie: string | undefined | null
): Promise<string | null> {
  if (!firebaseSessionCookie) return null;
  try {
    const { getAdminAuth, isAdminEmail } = await import("@/lib/firebase/admin");
    const decoded = await getAdminAuth().verifySessionCookie(firebaseSessionCookie, true);
    if (decoded.email_verified && isAdminEmail(decoded.email)) {
      return decoded.email || decoded.uid || "verified-founder";
    }
    return null;
  } catch {
    return null;
  }
}

export interface AccessInput {
  khojiCookie?: string | null;
  firebaseSessionCookie?: string | null;
  authorizationHeader?: string | null;
  tokenHeader?: string | null;
}

export async function checkKhojiPreviewAccess(
  input: AccessInput
): Promise<KhojiPreviewAccessResult> {
  if (!isKhojiPreviewEnabled()) {
    return {
      enabled: false,
      authorized: false,
      mode: "disabled",
      reason: "Private Khoji preview is disabled.",
    };
  }

  // On hosted environments, require a verified Founder Firebase session cookie even with flag set.
  if (isHostedEnvironment()) {
    const founder = await verifyFounderSessionCookie(input.firebaseSessionCookie);
    if (founder) {
      return { enabled: true, authorized: true, mode: "founder-session", actor: founder };
    }
    return {
      enabled: true,
      authorized: false,
      mode: "unauthorized",
      reason: "Verified Founder session required on hosted environment.",
    };
  }

  // 1. Check signed HttpOnly preview session cookie
  if (verifyKhojiPreviewSession(input.khojiCookie)) {
    return { enabled: true, authorized: true, mode: "cookie", actor: "khoji-preview-reviewer" };
  }

  // 2. Check explicit header token (Bearer or x-khoji-preview-token)
  const bearer = input.authorizationHeader?.startsWith("Bearer ")
    ? input.authorizationHeader.slice(7).trim()
    : null;
  if (verifyKhojiPreviewToken(input.tokenHeader) || verifyKhojiPreviewToken(bearer)) {
    return { enabled: true, authorized: true, mode: "token", actor: "khoji-token-reviewer" };
  }

  // 3. Check verified Founder Firebase session cookie
  const founder = await verifyFounderSessionCookie(input.firebaseSessionCookie);
  if (founder) {
    return { enabled: true, authorized: true, mode: "founder-session", actor: founder };
  }

  return {
    enabled: true,
    authorized: false,
    mode: "unauthorized",
    reason: "Valid Khoji preview token or verified Founder session required.",
  };
}

export async function checkKhojiPreviewRequest(
  req: NextRequest | Request
): Promise<KhojiPreviewAccessResult> {
  let khojiCookie: string | null = null;
  let firebaseSessionCookie: string | null = null;

  if ("cookies" in req && typeof req.cookies?.get === "function") {
    khojiCookie = req.cookies.get(KHOJI_PREVIEW_COOKIE_NAME)?.value ?? null;
    firebaseSessionCookie = req.cookies.get("__session")?.value ?? null;
  } else {
    const cookieHeader = req.headers.get("cookie") || "";
    for (const part of cookieHeader.split(";")) {
      const idx = part.indexOf("=");
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      if (k === KHOJI_PREVIEW_COOKIE_NAME) khojiCookie = v;
      if (k === "__session") firebaseSessionCookie = v;
    }
  }

  return checkKhojiPreviewAccess({
    khojiCookie,
    firebaseSessionCookie,
    authorizationHeader: req.headers.get("authorization"),
    tokenHeader: req.headers.get(KHOJI_PREVIEW_HEADER),
  });
}

export function getKhojiCookieOptions(isHttps: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
