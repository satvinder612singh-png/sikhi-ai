"use client";

/**
 * Client view of the signed-in account's verified server role (from /api/auth/role).
 * Replaces every client-side comparison against hard-coded admin email addresses:
 * the browser bundle no longer contains those addresses, and nothing typed into the
 * browser (or stored in localStorage) can unlock admin controls.
 */
import { useEffect, useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase/client";

export type VerifiedServerRole = {
  signedIn: boolean;
  role: string;
  isFounder: boolean;
  isModerator: boolean;
  isPageEditor: boolean;
  canManageFlyers: boolean;
  canReviewEditorial: boolean;
  isRestricted: boolean;
  founderNeedsEmailVerification: boolean;
};

export const SIGNED_OUT_ROLE: VerifiedServerRole = {
  signedIn: false,
  role: "member",
  isFounder: false,
  isModerator: false,
  isPageEditor: false,
  canManageFlyers: false,
  canReviewEditorial: false,
  isRestricted: false,
  founderNeedsEmailVerification: false,
};

const CACHE_MS = 60_000;
let cache: { uid: string; at: number; value: VerifiedServerRole } | null = null;
let pending: { uid: string; promise: Promise<VerifiedServerRole> } | null = null;
const listeners = new Set<(uid: string, v: VerifiedServerRole) => void>();

/** Legacy browser keys that held a typed admin email or an unverified admin flag. */
const LEGACY_ADMIN_KEYS = ["learnsikhi_active_email_v1", "learnsikhi_founder_admin_v1"];

export function clearLegacyAdminKeys(): void {
  if (typeof window === "undefined") return;
  try {
    for (const k of LEGACY_ADMIN_KEYS) window.localStorage.removeItem(k);
  } catch {
    // storage unavailable
  }
}

function normalize(data: unknown): VerifiedServerRole {
  const d = (data || {}) as Record<string, unknown>;
  if (d.ok !== true || d.signedIn !== true) return SIGNED_OUT_ROLE;
  return {
    signedIn: true,
    role: typeof d.role === "string" ? d.role : "member",
    isFounder: d.isFounder === true,
    isModerator: d.isModerator === true,
    isPageEditor: d.isPageEditor === true,
    canManageFlyers: d.canManageFlyers === true,
    canReviewEditorial: d.canReviewEditorial === true,
    isRestricted: d.isRestricted === true,
    founderNeedsEmailVerification: d.founderNeedsEmailVerification === true,
  };
}

/** Fetches (or returns the cached) verified role for the current Firebase user. Fails closed. */
export async function getVerifiedServerRole(opts: { force?: boolean } = {}): Promise<VerifiedServerRole> {
  if (typeof window === "undefined") return SIGNED_OUT_ROLE;
  clearLegacyAdminKeys();
  const fbUser = getFirebaseAuth()?.currentUser || null;
  if (!fbUser) {
    cache = null;
    return SIGNED_OUT_ROLE;
  }
  const uid = fbUser.uid;
  if (!opts.force && cache && cache.uid === uid && Date.now() - cache.at < CACHE_MS) return cache.value;
  if (pending && pending.uid === uid) return pending.promise;
  const promise = (async () => {
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch("/api/auth/role", {
        cache: "no-store",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const value = res.ok ? normalize(await res.json().catch(() => null)) : SIGNED_OUT_ROLE;
      // Only trust the answer if the same account is still signed in.
      if (getFirebaseAuth()?.currentUser?.uid !== uid) return SIGNED_OUT_ROLE;
      cache = { uid, at: Date.now(), value };
      listeners.forEach((l) => l(uid, value));
      return value;
    } catch {
      return SIGNED_OUT_ROLE;
    } finally {
      if (pending?.uid === uid) pending = null;
    }
  })();
  pending = { uid, promise };
  return promise;
}

export function resetVerifiedServerRole(): void {
  cache = null;
  pending = null;
}

/** React hook: the verified role for `uid` (pass the signed-in user's id, or null). */
export function useVerifiedServerRole(uid: string | null | undefined): VerifiedServerRole & { loaded: boolean } {
  const [state, setState] = useState<{ uid: string | null; value: VerifiedServerRole; loaded: boolean }>(() =>
    uid && cache?.uid === uid
      ? { uid, value: cache.value, loaded: true }
      : { uid: uid ?? null, value: SIGNED_OUT_ROLE, loaded: !uid }
  );

  useEffect(() => {
    if (!uid) {
      setState({ uid: null, value: SIGNED_OUT_ROLE, loaded: true });
      return;
    }
    let active = true;
    const onUpdate = (u: string, v: VerifiedServerRole) => {
      if (active && u === uid) setState({ uid, value: v, loaded: true });
    };
    listeners.add(onUpdate);
    void getVerifiedServerRole().then((v) => {
      if (active) setState({ uid, value: v, loaded: true });
    });
    return () => {
      active = false;
      listeners.delete(onUpdate);
    };
  }, [uid]);

  const current = state.uid === (uid ?? null) ? state : { value: SIGNED_OUT_ROLE, loaded: !uid };
  return { ...current.value, loaded: current.loaded };
}
