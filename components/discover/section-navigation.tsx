"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { groupForPath } from "@/lib/site-structure";
import { discoveryHref } from "@/lib/discovery-links";
import { isRemovedPublicHref } from "@/lib/public-feature-gates";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { useLocale } from "@/components/locale-provider";
import { DiscoverHeader } from "./discover-header";
import { useDiscoverSaves } from "./use-discover-saves";
import "@/app/discover.css";

type PageLink = { href: string; title: string };

export function SectionNavigation({ links }: { links: PageLink[] }) {
  const path = usePathname();
  const router = useRouter();
  const { locale } = useLocale();
  const { memberRailOpen, toggleMemberRail } = useSangatSocial();
  const { savedItems } = useDiscoverSaves();
  const group = groupForPath(path)?.id;
  const section =
    group === "research" || group === "learn" || group === "sangat"
      ? group
      : group === "publications" || path.startsWith("/articles/")
      ? "sikhstacks"
      : "other";

  // Keep editor-configured destinations accessible alongside the shared primary links,
  // while filtering out any removed public routes left in older CMS documents.
  const pages = new Map<string, string>();
  const primary = new Set(["/", "/khoji", "/learn", "/sikhstacks", "/sangat"]);
  for (const link of [
    ...links,
    { href: "/research", title: locale === "pa" ? "ਖੋਜ ਸਟੂਡੀਓ" : "Research Studio" },
    { href: "/sources", title: locale === "pa" ? "ਸਰੋਤ" : "Sources" },
    { href: "/dictionary", title: locale === "pa" ? "ਕੋਸ਼" : "Dictionary" },
    { href: "/sikhinterest", title: locale === "pa" ? "ਸਿੱਖ ਇੰਟਰਸਟ" : "SikhInterest" },
    { href: "/ask", title: "Khoj AI" },
  ]) {
    const target = discoveryHref(link.href);
    if (isRemovedPublicHref(target)) continue;
    if (!primary.has(target) && !pages.has(target)) pages.set(target, link.title);
  }
  return (
    <DiscoverHeader key={path} embedded activeSection={section}
      onOpenSaved={() => router.push("/#saved")} savedCount={savedItems.length}
      moreLinks={
        <nav data-edit-menu aria-label="More from LearnSikhi" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from(pages, ([href, title]) =>
            <Link key={href} className="discover-focus-ring rounded-lg px-3 py-3 text-sm font-medium hover:underline" href={href}>
              {title}
            </Link>)}
          <button type="button" aria-pressed={memberRailOpen} onClick={toggleMemberRail}
            className="discover-focus-ring rounded-lg px-3 py-3 text-left text-sm font-medium hover:underline">
            {locale === "pa" ? "ਸੰਗਤ" : memberRailOpen ? "Hide Sangat directory" : "Show Sangat directory"}
          </button>
        </nav>
      } />
  );
}
