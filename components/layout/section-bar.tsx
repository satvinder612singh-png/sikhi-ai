"use client";

import { DiscoveryLink } from "@/components/discover/discovery-link";
import { usePathname } from "next/navigation";
import { groupForPath } from "@/lib/site-structure";

/** One slim bar under the header that shows the other pages of the group you are in (Learning Academy, Heritage, ...). */
export function SectionBar() {
  const pathname = usePathname();
  const group = groupForPath(pathname);
  const p = (pathname || "").split("?")[0].replace(/\/$/, "") || "/";
  if (!group || group.items.length < 2 || group.bar === "never" || (group.bar === "not-on-home" && p === group.home)) return null;
  const current = (href: string) => p === href || p.startsWith(href + "/");
  return (
    <nav aria-label={group.title} className="border-t" style={{ borderColor: "var(--border-subtle)", background: "var(--bg-surface)" }}>
      <div className="mx-auto flex max-w-7xl items-center gap-4 overflow-x-auto px-4 sm:px-6 lg:px-8">
        {/* A label, not a link: the first item already goes to this group's main page. */}
        <span className="shrink-0 py-2.5 font-serif text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {group.title}
        </span>
        <ul className="flex min-w-0 items-center gap-1">
          {group.items.map((i) => (
            <li key={i.href} className="shrink-0">
              <DiscoveryLink
                href={i.href}
                aria-current={current(i.href) ? "page" : undefined}
                className="inline-flex min-h-[40px] items-center border-b-2 px-3 text-sm font-medium transition hover:opacity-100"
                style={{ borderColor: current(i.href) ? "var(--accent-primary)" : "transparent", color: current(i.href) ? "var(--text-primary)" : "var(--theme-text-muted)" }}
              >
                {i.label}
              </DiscoveryLink>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
