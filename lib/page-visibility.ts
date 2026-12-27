/** Which whole pages are open to visitors. The Founder changes this in Admin, and it takes effect at once. */
import { isRemovedPublicHref } from "@/lib/public-feature-gates";
import { SITE_GROUPS } from "@/lib/site-structure";

export const OTHER_PAGES = [{ href: "/ask", label: "Khoj AI" }, { href: "/digitisation", label: "Manuscript transcription" }, { href: "/games", label: "Games" }];
/** The front page, Privacy, sign-in and Admin always stay open. */
export const HIDEABLE_PAGES: string[] = [...SITE_GROUPS.flatMap((g) => g.items.map((i) => i.href)), ...OTHER_PAGES.map((p) => p.href)];
/** Hidden until the Founder chooses otherwise. Sources was taken off at the Founder’s request on 26 December 2026. */
export const DEFAULT_HIDDEN_PAGES: string[] = ["/sources"];

export const cleanHidden = (raw: unknown): string[] => (Array.isArray(raw) ? HIDEABLE_PAGES.filter((p) => raw.includes(p)) : DEFAULT_HIDDEN_PAGES);
const pathOf = (href: string) => href.trim().split(/[?#]/)[0].replace(/\/+$/, "") || "/";
/** The page an address belongs to, if it is one that can be hidden. */
export const hideablePage = (href: string): string | null => { const p = pathOf(href); return HIDEABLE_PAGES.find((h) => p === h || p.startsWith(`${h}/`)) ?? null; };
/** True for an address that leads nowhere for visitors: a page closed in the code, or one the Founder hid. */
export const isClosedHref = (href: string | null | undefined, hidden: string[]): boolean => { if (!href) return false; const page = hideablePage(href); return isRemovedPublicHref(href) || (page !== null && hidden.includes(page)); };
/** Where someone goes who opens a hidden page: the start of its section, or the front page. */
export const insteadOf = (page: string, hidden: string[]): string => { const home = SITE_GROUPS.find((g) => g.items.some((i) => i.href === page))?.home; return home && home !== page && !hidden.includes(home) ? home : "/"; };
/** A main menu item whose own page is hidden leads to the first open page of its section, or is left out. */
export const openHref = (href: string, hidden: string[]): string | null => (!isClosedHref(href, hidden) ? href : SITE_GROUPS.find((g) => g.home === href)?.items.find((i) => !isClosedHref(i.href, hidden))?.href ?? null);
