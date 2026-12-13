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

const WelcomeOnboardingModal = dynamic(
  () =>
    import("@/components/social/welcome-onboarding-modal").then(
      (m) => m.WelcomeOnboardingModal
    ),
  { ssr: false }
);

/**
 * Defers floating secondary overlays (member rail and onboarding modal) until after initial hydration so they never bloat initial
 * route JS bundles. Khoj AI has no floating button: it covered page content
 * and repeated the header's Khoj AI link, which opens the full /ask page.
 */
export function DeferredShellWidgets() {
  const pathname = usePathname();
  if (pathname?.startsWith("/granths/read")) {
    return null;
  }

  return (
    <>
      <SangatMemberRail />
      <WelcomeOnboardingModal />
    </>
  );
}
