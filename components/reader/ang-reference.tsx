"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LiveAngPanel } from "@/components/reader/live-ang-panel";
import { angHref } from "@/lib/ang-reference";

/** One Ang from BaniDB, for checking a reference. The address follows the Ang on screen, so it can be cited. */
export function AngReference({ ang }: { ang: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const onAngChange = useCallback(
    (next: number) => {
      if (pathname !== angHref(next)) router.push(angHref(next));
    },
    [pathname, router]
  );
  return (
    <div data-cms-locked="gurbani">
      <h1 className="sr-only">Sri Guru Granth Sahib Ji, Ang reference</h1>
      <LiveAngPanel key={ang} workId="sggs-darpan" supportsLiveAng initialAng={ang} chapters={[]} mode="ang" onAngChange={onAngChange} reference />
      <p className="mx-auto max-w-3xl px-4 text-sm sm:px-8" style={{ color: "var(--theme-text-muted)" }}>
        For checking references. The text, commentary and translation come from BaniDB, with the credits it gives.
      </p>
    </div>
  );
}
