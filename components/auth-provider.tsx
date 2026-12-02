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

export type AuthUser = {
  id: string;
  email: string | null;
  emailVerified?: boolean;
};

type AuthContextValue = {
  user: AuthUser | null;
  /** False when Firebase env vars are missing (auth cannot work). */
  configured: boolean;
  signOut: () => Promise<void>;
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
  const lastId = useRef<string | null>(initialUser?.id ?? null);
  const initializedRef = useRef(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;

    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      const next: AuthUser | null = fbUser
        ? {
            id: fbUser.uid,
            email: fbUser.email ?? null,
            emailVerified: fbUser.emailVerified,
          }
        : null;

      setUser(next);

      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          await fetch("/api/auth/session", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken }),
          });
          window.dispatchEvent(new Event("learnsikhi-session-synced"));
        } catch {
          // Ignore transient session sync failures
        }
      } else {
        clearCachedAdminSession();
        if (initializedRef.current && lastId.current !== null) {
          try {
            await fetch("/api/auth/session", { method: "DELETE" });
          } catch {
            // Ignore
          }
        }
      }

      const nextId = next?.id ?? null;
      if (initializedRef.current && nextId !== lastId.current) {
        lastId.current = nextId;
        router.refresh();
      } else {
        lastId.current = nextId;
        initializedRef.current = true;
      }
    });

    return () => unsubscribe();
  }, [router]);

  const signOut = useCallback(async () => {
    clearCachedAdminSession();
    const auth = getFirebaseAuth();
    if (auth) {
      await firebaseSignOut(auth);
    }
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      // Ignore
    }
    clearCachedAdminSession();
    setUser(null);
    lastId.current = null;
    router.push("/");
    router.refresh();
  }, [router]);

  const value = useMemo(
    () => ({ user, configured, signOut }),
    [user, configured, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
