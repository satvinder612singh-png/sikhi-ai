"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  type AuthError,
  type OAuthCredential,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useAuth } from "@/components/auth-provider";

type Mode = "signin" | "signup";

function GoogleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

function getFriendlyAuthError(err: unknown, fallback: string): string {
  const code = (err as AuthError | undefined)?.code || "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "";
    case "auth/operation-not-allowed":
      return "Google sign-in is not enabled yet in Firebase Authentication. Please sign in with email and password or contact the Founder.";
    case "auth/unauthorized-domain":
      return "This domain is not yet authorised for Google sign-in in Firebase Authentication.";
    case "auth/credential-already-in-use":
      return "That Google account is already linked to another Learn Sikhi account.";
    case "auth/email-already-in-use":
      return "An account already exists with this email. Sign in below instead.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return "Incorrect email or password. Please try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export function LoginForm({
  next,
  callbackError,
}: {
  next: string;
  callbackError: boolean;
}) {
  const { configured } = useAuth();
  const emailId = useId();
  const passwordId = useId();

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [pendingGoogleCred, setPendingGoogleCred] =
    useState<OAuthCredential | null>(null);
  const [error, setError] = useState(
    callbackError
      ? "That confirmation link is invalid or has expired. Please sign in again."
      : ""
  );
  const [notice, setNotice] = useState("");
  const [leaving, setLeaving] = useState(false);

  /** Starts the server session (httpOnly cookie). Returns false if the server did not accept it. */
  async function syncServerSession(idToken: string): Promise<boolean> {
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (!res.ok) return false;
      const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      return body?.ok !== false;
    } catch {
      return false;
    }
  }

  /**
   * The one place that leaves the sign-in page. It is a full page load, on purpose:
   * - the new httpOnly session cookie must reach a fresh server render of the destination, and the client router
   *   still holds signed-out copies of pages it prefetched before sign-in;
   * - the auth provider also reacts to sign-in, and two soft router actions at once (refresh + replace) can leave
   *   Next.js's router queue with a discarded refresh, so the navigation never commits and the page stays here.
   */
  function leaveSignInPage() {
    setLeaving(true);
    window.location.replace(next);
  }

  async function finishSignIn(idToken: string): Promise<boolean> {
    if (!(await syncServerSession(idToken))) {
      setError("You are signed in, but your session could not be started. Please try again.");
      return false;
    }
    leaveSignInPage();
    return true;
  }

  function handleAccountExistsLinking(err: unknown): boolean {
    const authErr = err as AuthError & { customData?: { email?: string } };
    if (authErr?.code !== "auth/account-exists-with-different-credential") {
      return false;
    }
    const cred = GoogleAuthProvider.credentialFromError(authErr);
    if (cred) {
      setPendingGoogleCred(cred);
    }
    const existingEmail =
      typeof authErr.customData?.email === "string"
        ? authErr.customData.email.trim()
        : "";
    if (existingEmail) {
      setEmail(existingEmail);
    }
    setMode("signin");
    setError("");
    setNotice(
      "An account already exists for this email. Sign in with your existing password below to securely link Google — your profile, contributions, and role will be preserved."
    );
    return true;
  }

  // Complete Google redirect flow when popup fallback was used on mobile/strict browsers
  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    let active = true;

    void getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;
        setGoogleBusy(true);
        const idToken = await result.user.getIdToken(true);
        await finishSignIn(idToken);
      })
      .catch((err) => {
        if (!active) return;
        if (handleAccountExistsLinking(err)) return;
        const msg = getFriendlyAuthError(
          err,
          "Could not complete Google sign-in. Please try again."
        );
        if (msg) setError(msg);
      })
      .finally(() => {
        if (active) setGoogleBusy(false);
      });

    return () => {
      active = false;
    };
  }, [next]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleGoogleSignIn() {
    if (busy || googleBusy) return;
    const auth = getFirebaseAuth();
    if (!auth) {
      setError("Sign-in is not configured yet.");
      return;
    }

    setGoogleBusy(true);
    setError("");
    setNotice("");

    const provider = createGoogleProvider();
    try {
      const cred = await signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken(true);
      await finishSignIn(idToken);
    } catch (err) {
      const code = (err as AuthError | undefined)?.code || "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirErr) {
          const msg = getFriendlyAuthError(
            redirErr,
            "Could not start Google sign-in. Please try again."
          );
          if (msg) setError(msg);
          return;
        }
      }
      if (handleAccountExistsLinking(err)) return;
      const msg = getFriendlyAuthError(
        err,
        "Google sign-in failed. Please try again."
      );
      if (msg) setError(msg);
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || googleBusy) return;

    const auth = getFirebaseAuth();
    if (!auth) {
      setError("Sign-in is not configured yet.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (mode === "signin") {
        const cred = await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        if (pendingGoogleCred) {
          try {
            await linkWithCredential(cred.user, pendingGoogleCred);
          } catch (linkErr) {
            const linkCode = (linkErr as AuthError | undefined)?.code || "";
            if (linkCode !== "auth/provider-already-linked") {
              throw linkErr;
            }
          }
          setPendingGoogleCred(null);
        }
        const idToken = await cred.user.getIdToken(true);
        await finishSignIn(idToken);
      } else {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        const idToken = await cred.user.getIdToken();
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Optional verification email send
        }
        await finishSignIn(idToken);
      }
    } catch (err) {
      const msg = getFriendlyAuthError(
        err,
        "Something went wrong. Please try again."
      );
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordReset() {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError("Sign-in is not configured yet.");
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your email address above, then click Forgot password.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setNotice(
        "If an account exists for that email, a password reset link has been sent."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send password reset email."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) {
      setError("Sign in first to resend your verification email.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendEmailVerification(auth.currentUser);
      setNotice(
        "Verification email sent! Please check your inbox and spam folder."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not resend verification email right now."
      );
    } finally {
      setBusy(false);
    }
  }

  const isSignIn = mode === "signin";
  const anyBusy = busy || googleBusy || leaving;
  const inputClass =
    "mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] px-4 py-3 text-base text-[var(--text-primary)] placeholder:text-[var(--theme-text-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40";

  return (
    <div
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--card-border)",
        color: "var(--text-primary)",
      }}
      className="theme-card w-full max-w-md rounded-2xl border p-6 shadow-xl backdrop-blur sm:p-9"
    >
      <h1 className="font-serif text-3xl font-semibold text-[var(--text-primary)]">
        {isSignIn ? "Welcome back" : "Join Learn Sikhi"}
      </h1>
      <p
        style={{ color: "var(--theme-text-muted)" }}
        className="mt-2 text-sm leading-relaxed"
      >
        {isSignIn
          ? "Sign in to join Sangat discussions, write on SikhStacks, and study Gurbani."
          : "A free account lets you participate in Sangat discussions, publish essays, and collaborate with Sikh scholars."}
      </p>

      {!configured && (
        <p
          role="alert"
          className="mt-5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-[var(--accent-text,var(--accent-primary))]"
        >
          Authentication is not configured. Add your{" "}
          <code>NEXT_PUBLIC_FIREBASE_*</code> keys to <code>.env.local</code>.
        </p>
      )}

      <div className="mt-6">
        <button
          type="button"
          disabled={anyBusy || !configured}
          onClick={() => void handleGoogleSignIn()}
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="flex min-h-[46px] w-full items-center justify-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:border-[var(--accent-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <GoogleIcon />
          <span>
            {googleBusy ? "Connecting to Google…" : "Continue with Google"}
          </span>
        </button>

        <div className="my-5 flex items-center gap-3">
          <div
            style={{ backgroundColor: "var(--border-subtle)" }}
            className="h-px flex-1"
          />
          <span
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs font-medium uppercase tracking-wider"
          >
            or with email
          </span>
          <div
            style={{ backgroundColor: "var(--border-subtle)" }}
            className="h-px flex-1"
          />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
        <div>
          <label
            htmlFor={emailId}
            className="text-sm font-medium text-[var(--text-primary)]"
          >
            Email
          </label>
          <input
            id={emailId}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClass}
          />
        </div>
        <div>
          <label
            htmlFor={passwordId}
            className="text-sm font-medium text-[var(--text-primary)]"
          >
            Password
          </label>
          <input
            id={passwordId}
            type="password"
            required
            minLength={8}
            autoComplete={isSignIn ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            className={inputClass}
          />
          {isSignIn && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={anyBusy || !configured}
                onClick={() => void handlePasswordReset()}
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex min-h-6 items-center font-medium hover:underline disabled:opacity-50"
              >
                Forgot password?
              </button>
              <button
                type="button"
                disabled={anyBusy || !configured}
                onClick={() => void handleResendVerification()}
                style={{ color: "var(--theme-text-muted)" }}
                className="inline-flex min-h-6 items-center hover:text-[var(--accent-text,var(--accent-primary))] hover:underline disabled:opacity-50"
              >
                Resend verification email
              </button>
            </div>
          )}
        </div>

        <div aria-live="polite" className="min-h-[1.25rem] text-sm">
          {error && (
            <p role="alert" className="text-red-500 dark:text-red-300 font-medium">
              {error}
            </p>
          )}
          {notice && (
            <p
              style={{ color: "var(--accent-text, var(--accent-primary))" }}
              className="font-medium"
            >
              {notice}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={anyBusy || !configured}
          style={{
            background: "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
            color: "var(--cta-text)",
          }}
          className="min-h-[46px] w-full rounded-xl px-5 py-3 text-sm font-semibold transition hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy || leaving
            ? "Please wait…"
            : pendingGoogleCred
              ? "Sign in & Link Google"
              : isSignIn
                ? "Sign in"
                : "Create account"}
        </button>
      </form>

      <p
        style={{ color: "var(--theme-text-muted)" }}
        className="mt-6 text-center text-sm"
      >
        {isSignIn ? "New to Learn Sikhi?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(isSignIn ? "signup" : "signin");
            setPendingGoogleCred(null);
            setError("");
            setNotice("");
          }}
          style={{ color: "var(--accent-text, var(--accent-primary))" }}
          className="inline-flex min-h-6 items-center font-semibold underline-offset-4 hover:underline focus:outline-none focus-visible:underline"
        >
          {isSignIn ? "Create an account" : "Sign in"}
        </button>
      </p>
    </div>
  );
}
