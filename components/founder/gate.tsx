"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/components/auth-provider";
import { useVerifiedServerRole } from "@/lib/verified-role-client";
import "./founder.css";

/** Shows its contents to the Founder. The contents hold nothing private themselves: every request is checked by the server. */
export function FounderGate({ children }: { children: ReactNode }) {
  const { user, authReady } = useAuth(), path = usePathname();
  const role = useVerifiedServerRole(user?.id ?? null);
  if (authReady && user && role.isFounder) return <>{children}</>;
  const waiting = !authReady || (user && !role.loaded);
  return (
    <main className="fa fa-gate">
      {waiting ? <p role="status">Checking your sign-in…</p> : !user ? <><h1>Sign in to continue</h1><p>This page is for the Founder of LearnSikhi.</p><Link className="fa-primary" href={`/login?next=${encodeURIComponent(path || "/admin")}`}>Sign in</Link></>
        : <><h1>This page is for the Founder</h1><p>{role.founderNeedsEmailVerification ? "Verify your email address first. Open Admin to send the message again." : "You are signed in with a different account."}</p><Link className="fa-primary" href="/admin">Open Admin</Link></>}
    </main>
  );
}
