"use client";

import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, BookOpen, Compass, PenLine, Shield, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";

const DISMISS_PREFIX = "learnsikhi_welcome_dismissed_v1_";

export function WelcomeOnboardingModal() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") {
      setVisible(false);
      return;
    }

    const storageKey = `${DISMISS_PREFIX}${user.id}`;
    if (window.localStorage.getItem(storageKey) === "1") {
      setVisible(false);
      return;
    }

    let cancelled = false;
    fetch(`/api/profiles?id=${encodeURIComponent(user.id)}`, {
      cache: "no-store",
      credentials: "include",
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const prof = data?.profile;
        // Show only for new members who have not completed onboarding yet
        if (prof && prof.onboarding_completed !== true && !prof.bio) {
          setVisible(true);
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleDismiss = () => {
    if (user?.id && typeof window !== "undefined") {
      window.localStorage.setItem(`${DISMISS_PREFIX}${user.id}`, "1");
    }
    setVisible(false);
  };

  if (!visible || !user) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-learnsikhi-title"
      className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <div
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        className="relative w-full max-w-lg rounded-2xl border p-6 shadow-2xl space-y-5"
      >
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss welcome dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 opacity-70 hover:opacity-100"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5 pr-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gold">
            Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh
          </p>
          <h2
            id="welcome-learnsikhi-title"
            className="font-serif text-2xl font-bold"
          >
            Welcome to Learn Sikhi
          </h2>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs leading-relaxed"
          >
            Learn Sikhi is a free, human-led community for Gurbani study,
            respectful Sangat dialogue, and Sikh historical scholarship. Choose
            where you would like to begin:
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link
            href="/khoji"
            onClick={handleDismiss}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3.5 hover:border-[var(--accent-primary)] transition-colors space-y-1"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <BookOpen className="w-4 h-4 text-gold" />
              Explore Sikh History on Khoji
            </div>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-snug"
            >
              Trace historical people, places, events, and primary sources.
            </p>
          </Link>

          <Link
            href="/studio"
            onClick={handleDismiss}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3.5 hover:border-[var(--accent-primary)] transition-colors space-y-1"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <PenLine className="w-4 h-4 text-gold" />
              Write on SikhStacks
            </div>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-snug"
            >
              Share reflections, research essays, or submit work for editorial
              review.
            </p>
          </Link>

          <Link
            href="/profile#apply-role"
            onClick={handleDismiss}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3.5 hover:border-[var(--accent-primary)] transition-colors space-y-1"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <BadgeCheck className="w-4 h-4 text-purple-400" />
              Scholar Verification
            </div>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-snug"
            >
              Traditional Sikh scholars & independent historians can apply
              privately.
            </p>
          </Link>

          <Link
            href="/profile#apply-role"
            onClick={handleDismiss}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3.5 hover:border-[var(--accent-primary)] transition-colors space-y-1"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <Shield className="w-4 h-4 text-emerald-400" />
              Volunteer as Sevadar
            </div>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-snug"
            >
              Help care for respectful dialogue, flyers, and community support.
            </p>
          </Link>
        </div>

        <div className="flex items-center justify-between pt-1">
          <Link
            href="/sangat"
            onClick={handleDismiss}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline"
          >
            <Compass className="w-3.5 h-3.5" />
            {SANGAT_CHAT_ENABLED ? "Explore Sangat Lounge" : "Explore Sangat"}
          </Link>
          <button
            type="button"
            onClick={handleDismiss}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-lg border px-3.5 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
