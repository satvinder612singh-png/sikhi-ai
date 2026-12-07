"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const SangatMemberRail = dynamic(
  () =>
    import("@/components/sangat/sangat-member-rail").then(
      (m) => m.SangatMemberRail
    ),
  { ssr: false }
);

const SevaConcierge = dynamic(
  () => import("@/components/seva-concierge").then((m) => m.SevaConcierge),
  { ssr: false }
);

const WelcomeOnboardingModal = dynamic(
  () =>
    import("@/components/social/welcome-onboarding-modal").then(
      (m) => m.WelcomeOnboardingModal
    ),
  { ssr: false }
);

/**
 * Defers floating secondary overlays (member rail, Khoj AI concierge, and
 * onboarding modal) until after initial hydration so they never bloat initial
 * route JS bundles.
 */
export function DeferredShellWidgets() {
  const pathname = usePathname();
  if (pathname?.startsWith("/granths/read")) {
    return null;
  }

  return (
    <>
      <SangatMemberRail />
      <SevaConcierge />
      <WelcomeOnboardingModal />
    </>
  );
}
