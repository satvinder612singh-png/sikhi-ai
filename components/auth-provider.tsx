"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  onIdTokenChanged,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { installVisitorPreviewFetch, isVisitorPreviewFrame } from "@/lib/visitor-preview";

// In a phone/tablet visitor preview frame, every request is made as a signed-out visitor (no-op elsewhere).
installVisitorPreviewFetch();

export type AuthUser = {
  id: string;
  email: string | null;
  emailVerified?: boolean;
};

type AuthContextValue = {
  user: AuthUser | null;
  /** False while Firebase Auth is still resolving initial client session state. */
  authReady: boolean;
  /** False when Firebase env vars are missing (auth cannot work). */
  configured: boolean;
  /** Reloads Firebase Auth user, forces a fresh ID token, and re-syncs the __session cookie. */
  refreshSession: () => Promise<AuthUser | null>;
  signOut: (redirectTo?: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function clearCachedAdminSession() {
  if (typeof window === "undefined") return;
  try {
    let removedAny = false;
    for (const key of [
      "learnsikhi_admin_token_v1",
      "learnsikhi_founder_admin_v1",
      "learnsikhi_active_email_v1",
      "learnsikhi_live_edit_mode_v1",
    ]) {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key);
        removedAny = true;
      }
    }
    const keysToPurge: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith("learnsikhi_studio_autosave_") ||
          k.startsWith("learnsikhi_recent_searches_") ||
          k.startsWith("learnsikhi_workspace_cache_"))
      ) {
        keysToPurge.push(k);
      }
    }
    for (const k of keysToPurge) {
      window.localStorage.removeItem(k);
    }
    if (removedAny) {
      window.dispatchEvent(new Event("learnsikhi-admin-change"));
      window.dispatchEvent(new Event("learnsikhi-edit-mode-change"));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Hydrates Firebase Auth on the client so public pages stay static/ISR (zero server auth CPU)
 * and syncs the HTTP-only `__session` cookie via `/api/auth/session` for server API routes.
 */
export function AuthProvider({
  initialUser,
  configured,
  children,
}: {
  initialUser: AuthUser | null;
  configured: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [authReady, setAuthReady] = useState<boolean>(!configured);
  const lastId = useRef<string | null>(initialUser?.id ?? null);
  const initializedRef = useRef(false);
  const reloadedUnverifiedUidRef = useRef<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthReady(true);
      return;
    }

    let sessionSync: AbortController | null = null;
    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      sessionSync?.abort();
      const sync = new AbortController();
      sessionSync = sync;
      const isCurrent = () => !sync.signal.aborted && auth.currentUser?.uid === fbUser?.uid;
      // If a user recently verified their email in another tab/email client,
      // refresh their Firebase Auth record once so emailVerified isn't stale.
      if (
        fbUser &&
        !fbUser.emailVerified &&
        reloadedUnverifiedUidRef.current !== fbUser.uid
      ) {
        setAuthReady(false);
        reloadedUnverifiedUidRef.current = fbUser.uid;
        try {
          await fbUser.reload();
        } catch {
          // Non-fatal
        }
      }

      if (!isCurrent()) return;
      const next: AuthUser | null = fbUser
        ? {
            id: fbUser.uid,
            email: fbUser.email ?? null,
            emailVerified: fbUser.emailVerified,
          }
        : null;

      setUser(next);
      setAuthReady(true);

      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken(Boolean(fbUser.emailVerified));
          if (!isCurrent()) return;
          await fetch("/api/auth/session", {
            signal: sync.signal,
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken }),
          });
          if (isCurrent()) window.dispatchEvent(new Event("learnsikhi-session-synced"));
        } catch {
          // Ignore transient session sync failures
        }
      } else {
        reloadedUnverifiedUidRef.current = null;
        clearCachedAdminSession();
        if (initializedRef.current && lastId.current !== null) {
          try {
            await fetch("/api/auth/session", {
              signal: sync.signal,
              method: "DELETE",
              credentials: "include",
            });
          } catch {
            // Ignore
          }
        }
      }

      if (!isCurrent()) return;
      const nextId = next?.id ?? null;
      if (initializedRef.current && nextId !== lastId.current) {
        lastId.current = nextId;
        // The sign-in page leaves with its own full page load once its session is ready. Refreshing it here as
        // well raced that navigation and could leave the browser stuck on /login, so it is left alone.
        if (!isSignInPage()) router.refresh();
      } else {
        lastId.current = nextId;
        initializedRef.current = true;
      }
    });

    return () => {
      sessionSync?.abort();
      unsubscribe();
    };
  }, [router]);

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    const auth = getFirebaseAuth();
    const fbUser = auth?.currentUser;
    if (!fbUser) {
      setUser(null);
      return null;
    }
    try {
      await fbUser.reload();
    } catch {
      // ignore transient reload error
    }
    const idToken = await fbUser.getIdToken(true);
    if (auth?.currentUser?.uid !== fbUser.uid) return null;
    await fetch("/api/auth/session", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (auth?.currentUser?.uid !== fbUser.uid) return null;
    const refreshed: AuthUser = {
      id: fbUser.uid,
      email: fbUser.email ?? null,
      emailVerified: fbUser.emailVerified,
    };
    setUser(refreshed);
    window.dispatchEvent(new Event("learnsikhi-session-synced"));
    window.dispatchEvent(new Event("learnsikhi-admin-change"));
    return refreshed;
  }, []);

  const signOut = useCallback(
    async (redirectTo = "/") => {
      clearCachedAdminSession();
      const auth = getFirebaseAuth();
      if (auth) {
        await firebaseSignOut(auth);
      }
      if (auth?.currentUser) return;
      try {
        await fetch("/api/auth/session", {
          method: "DELETE",
          credentials: "include",
        });
      } catch {
        // Ignore
      }
      if (auth?.currentUser) return;
      clearCachedAdminSession();
      setUser(null);
      lastId.current = null;
      router.push(redirectTo);
      router.refresh();
    },
    [router]
  );

  // Inside a phone/tablet preview frame the page is shown as a signed-out visitor would see it.
  const [visitorPreview] = useState(isVisitorPreviewFrame);
  const value = useMemo(
    () => ({ user: visitorPreview ? null : user, authReady, configured, refreshSession, signOut }),
    [visitorPreview, user, authReady, configured, refreshSession, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function isSignInPage(): boolean {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname.replace(/\/$/, "");
  return p === "/login" || p === "/auth";
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
