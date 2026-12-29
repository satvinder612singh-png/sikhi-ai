"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Highlighter, Bookmark, ChevronDown, Mail, Menu, Search, User, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { useLocale } from "@/components/locale-provider";
import { useAuth } from "@/components/auth-provider";
import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { useCurrentUserRole } from "@/lib/admin-command";
import { useHiddenPages, useKhojiOpen } from "@/components/cms/hidden-pages";
import { isClosedHref, openHref } from "@/lib/page-visibility";
import { fourParts, mainMenu } from "@/lib/visual-cms";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";

interface DiscoverHeaderProps {
  embedded?: boolean;
  moreLinks?: React.ReactNode;
  savedCount: number;
  onOpenSaved: () => void;
  activeSection?: "discover" | "research" | "sikhinterest" | "sikhstacks" | "publications" | "dictionary" | "learn" | "sangat" | "other";
}

export function DiscoverHeader({
  savedCount,
  onOpenSaved,
  activeSection = "discover",
  embedded = false,
  moreLinks,
}: DiscoverHeaderProps) {
  const pathname = usePathname();
  const loginHref = pathname === "/login" ? "/login" : "/login?next=" + encodeURIComponent(pathname);
  const { locale, setLocale, t } = useLocale();
  const { user, signOut } = useAuth();
  const { isAdmin, isPageEditor } = useCurrentUserRole();
  const { navigation } = useVisualCms(), closed = useHiddenPages();
  const { myProfile, totalBadgeCount, openCommandPalette, openInbox } =
    useSangatSocial();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const shortcutsRef = useRef<HTMLElement>(null);
  const mobileMenuId = useId();
  const accountMenuId = useId();

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        document.getElementById(mobileMenuId + "-button")?.focus();
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mobileMenuOpen, mobileMenuId]);

  // On phones the six links scroll sideways: keep the current page's link in view.
  useEffect(() => {
    const nav = shortcutsRef.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = current.offsetLeft - nav.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [activeSection, locale, mobileMenuOpen]);

  // The sections behind the built-in menu items. A link the Founder adds is current when its own page is open.
  const sections: Record<string, string[]> = { "/": ["discover"], "/khoji": ["research"], "/learn": ["learn", "dictionary"], "/sikhstacks": ["sikhstacks", "publications", "sikhinterest"], "/sangat": ["sangat"] };
  const four = useKhojiOpen() || /^\/khoji\/(preview|gurus)(\/|$)/.test(pathname);
  const primaryLinks = (four ? fourParts(navigation) : mainMenu(navigation)).filter((item) => item.visible && openHref(item.href, closed)).map((item) => ({
    href: openHref(item.href, closed)!, labelEn: item.label, labelPa: item.labelPa || item.label,
    active: sections[item.href]?.includes(activeSection) ?? (pathname === item.href || pathname.startsWith(`${item.href}/`)),
  }));

  const isStaff = Boolean(user && (isAdmin || isPageEditor));
  const askLabel = locale === "pa" ? "ਸਵਾਲ ਪੁੱਛੋ" : "Ask a question";
  const searchLabel = locale === "pa" ? "LearnSikhi ਖੋਜੋ" : "Search LearnSikhi";
  const signInLabel = locale === "pa" ? t("nav.sign_in") : "Sign in";

  const Frame = embedded ? "div" : "header";
  return (
    <Frame
      data-site-part="header"
      style={{
        backgroundColor: "var(--dp-bg)",
        borderColor: "var(--dp-border)",
      }}
      className={embedded ? "discover-preview-root dp-embedded w-full" : "sticky top-0 z-40 w-full border-b backdrop-blur-md"}
    >
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Emblem + Primary Nav */}
        <div className="flex items-center gap-5 min-w-0">
          <Link
            href="/"
            aria-label="LearnSikhi Discover home"
            className="discover-focus-ring inline-flex shrink-0 items-center gap-2.5 rounded-xl py-0.5"
          >
            <span data-brand="mark" className="inline-flex"><BrandLogo size="sm" adaptiveBackdrop={false} /></span>
            <span
              data-brand="word"
              style={{ color: "var(--dp-ink)" }}
              className={`font-serif text-[21px] sm:text-[23px] font-bold tracking-tight ${
                locale === "pa" ? "font-gurmukhi" : ""
              }`}
            >
              LearnSikhi
            </span>
          </Link>

          <nav data-edit-menu aria-label="Primary navigation" className="dp-primary hidden xl:flex items-center gap-4">
            {primaryLinks.map((item) => {
              const label = locale === "pa" ? item.labelPa : item.labelEn;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  style={{
                    color: item.active ? "var(--dp-ink)" : "var(--dp-ink-muted)",
                    borderColor: item.active ? "var(--dp-nav-underline)" : "transparent",
                  }}
                  className={`discover-focus-ring inline-flex min-h-[40px] items-center border-b-2 px-0.5 text-[15px] transition-colors hover:opacity-95 ${
                    item.active ? "font-bold" : "font-medium"
                  } ${locale === "pa" ? "font-gurmukhi" : ""}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Search, Saved, Ask CTA, Accessibility & Account */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Keep every destination reachable when the desktop menu first fits. */}
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label={`${searchLabel} (Ctrl+K)`}
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              color: "var(--dp-ink-muted)",
              borderColor: "var(--dp-border)",
            }}
            className="discover-focus-ring discover-search inline-flex h-10 items-center gap-2 rounded-full border text-sm font-normal transition hover:opacity-90"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={`truncate ${locale === "pa" ? "font-gurmukhi" : ""}`}>
              {searchLabel}
            </span>
          </button>

          {/* Saved Drawer Trigger */}
          <button
            type="button"
            onClick={onOpenSaved}
            aria-label={
              locale === "pa"
                ? `ਸੰਭਾਲੀਆਂ ਆਈਟਮਾਂ (${savedCount})`
                : `Saved items (${savedCount})`
            }
            style={{
              backgroundColor: "var(--dp-surface)",
              color: "var(--dp-ink)",
              borderColor: "var(--dp-border)",
            }}
            className="discover-focus-ring relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition hover:opacity-90"
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {savedCount > 0 && (
              <span
                style={{
                  backgroundColor: "var(--dp-link)",
                  color: "var(--dp-on-link, #ffffff)",
                }}
                className="absolute -top-1 -right-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold"
              >
                {savedCount > 9 ? "9+" : savedCount}
              </span>
            )}
          </button>

          {/* Ask a question primary cobalt pill */}
          <Link
            href="/qna?ask=1"
            style={{
              backgroundColor: "var(--dp-link)",
              color: "var(--dp-on-link, #ffffff)",
            }}
            className={`discover-focus-ring hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition hover:brightness-95 ${
              locale === "pa" ? "font-gurmukhi" : ""
            }`}
          >
            {askLabel}
          </Link>

          {/* Desktop Punjabi switch + Theme/Accessibility + Account */}
          <div className="dp-account hidden xl:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "pa" : "en")}
              aria-pressed={locale === "pa"}
              aria-label={`${locale === "en" ? "ਪੰਜਾਬੀ" : "English"} · ${t("a11y.language_label")}`}
              style={{
                backgroundColor:
                  locale === "pa" ? "var(--dp-pill-active-bg)" : "var(--dp-surface)",
                color:
                  locale === "pa" ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
                borderColor: "var(--dp-border)",
              }}
              className="discover-focus-ring inline-flex min-h-[40px] items-center justify-center rounded-full border px-3 py-1.5 text-xs font-bold font-gurmukhi whitespace-nowrap transition"
            >
              {locale === "en" ? "ਪੰਜਾਬੀ" : "EN"}
            </button>

            <ThemeSwitcher compactBelow2xl />

            {user ? (
              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => { setMobileMenuOpen(false); setAccountMenuOpen((v) => !v); }}
                  aria-expanded={accountMenuOpen}
                  aria-controls={accountMenuId}
                  aria-label="Account menu"
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 py-1 text-xs font-semibold transition"
                >
                  <SikhHeritageAvatar
                    preset={myProfile?.avatar_preset || "khanda-crest"}
                    customDataUrl={myProfile?.custom_avatar_data_url || null}
                    size="sm"
                    className="!h-7 !w-7 !rounded-full !border"
                  />
                  <ChevronDown className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                </button>

                {accountMenuOpen && (
                  <div
                    id={accountMenuId}
                    role="menu"
                    style={{
                      backgroundColor: "var(--dp-surface)",
                      borderColor: "var(--dp-border-strong)",
                      color: "var(--dp-ink)",
                    }}
                    className="absolute right-0 mt-2 w-56 rounded-2xl border p-2 shadow-xl z-50"
                  >
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="discover-focus-ring flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <User className="h-4 w-4" aria-hidden="true" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      href="/profile/highlights"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="discover-focus-ring flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Highlighter className="h-4 w-4" aria-hidden="true" />
                      <span>My highlights</span>
                    </Link>
                    {SANGAT_CHAT_ENABLED && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        openInbox("messages");
                      }}
                      className="discover-focus-ring flex w-full min-h-[40px] items-center justify-between rounded-xl px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Mail className="h-4 w-4" aria-hidden="true" />
                        <span>Inbox</span>
                      </span>
                      {totalBadgeCount > 0 && (
                        <span
                          style={{
                            backgroundColor: "var(--dp-link)",
                            color: "var(--dp-on-link, #ffffff)",
                          }}
                          className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                        >
                          {totalBadgeCount}
                        </span>
                      )}
                    </button>
                    )}
                    <Link
                      href="/workspace"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="discover-focus-ring flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                      <span>{t("nav.workspace")}</span>
                    </Link>
                    {isStaff && (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        style={{ borderColor: "var(--dp-border)" }}
                        className="discover-focus-ring mt-1 flex min-h-[40px] items-center rounded-xl border-t px-3 py-2 text-xs font-semibold opacity-80 hover:opacity-100"
                      >
                        Admin
                      </Link>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void signOut("/");
                      }}
                      style={{ borderColor: "var(--dp-border)" }}
                      className="discover-focus-ring mt-1 flex w-full min-h-[40px] items-center rounded-xl border-t px-3 py-2 text-sm font-medium opacity-80 hover:opacity-100"
                    >
                      {t("nav.sign_out")}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href={loginHref}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex min-h-[40px] items-center justify-center rounded-full border px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition hover:opacity-90"
              >
                {signInLabel}
              </Link>
            )}
          </div>

          {/* Mobile / Tablet Menu Button */}
          <button
            type="button"
            onClick={() => { setAccountMenuOpen(false); setMobileMenuOpen((v) => !v); }}
            aria-expanded={mobileMenuOpen}
            id={mobileMenuId + "-button"}
            aria-controls={mobileMenuId}
            aria-label={mobileMenuOpen ? t("nav.close") : t("nav.menu")}
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border)",
              color: "var(--dp-ink)",
            }}
            className={"discover-focus-ring dp-menu-button inline-flex h-10 w-10 items-center justify-center rounded-full border" + (moreLinks ? "" : " xl:hidden")}
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Drawer */}
      <div
        id={mobileMenuId}
        hidden={!mobileMenuOpen}
        style={{
          backgroundColor: "var(--dp-surface)",
          borderColor: "var(--dp-border)",
          color: "var(--dp-ink)",
        }}
        className={"dp-menu-panel max-h-[65dvh] overflow-y-auto overscroll-contain border-t px-4 py-4" + (moreLinks ? "" : " xl:hidden")}
      >
        <div className="mx-auto max-w-2xl space-y-4" onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) setMobileMenuOpen(false);
        }}>
          <nav data-edit-menu aria-label="Mobile navigation" className="dp-drawer-primary grid grid-cols-2 gap-2">
            {primaryLinks.map((item) => {
              const label = locale === "pa" ? item.labelPa : item.labelEn;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={item.active ? "page" : undefined}
                  style={{
                    backgroundColor: item.active
                      ? "var(--dp-pill-active-bg)"
                      : "var(--dp-surface-subtle)",
                    color: item.active ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
                  }}
                  className={`discover-focus-ring flex min-h-[44px] items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold ${
                    locale === "pa" ? "font-gurmukhi" : ""
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          {moreLinks}

          <div className="dp-drawer-controls space-y-4">
          <Link
            href="/qna?ask=1"
            onClick={() => setMobileMenuOpen(false)}
            style={{
              backgroundColor: "var(--dp-link)",
              color: "var(--dp-on-link, #ffffff)",
            }}
            className={`discover-focus-ring flex min-h-[44px] w-full items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold ${
              locale === "pa" ? "font-gurmukhi" : ""
            }`}
          >
            {askLabel}
          </Link>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLocale(locale === "en" ? "pa" : "en")}
                aria-pressed={locale === "pa"}
                aria-label={t("a11y.language_label")}
                style={{
                  backgroundColor:
                    locale === "pa" ? "var(--dp-pill-active-bg)" : "var(--dp-surface-subtle)",
                  color:
                    locale === "pa" ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
                  borderColor: "var(--dp-border)",
                }}
                className="discover-focus-ring inline-flex min-h-[44px] items-center rounded-xl border px-3.5 py-2 text-xs font-bold font-gurmukhi"
              >
                {locale === "en" ? "ਪੰਜਾਬੀ" : "English (EN)"}
              </button>
            </div>
            <ThemeSwitcher inline />

            {user ? (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ borderColor: "var(--dp-border)" }}
                  className="discover-focus-ring inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold"
                >
                  <span>Profile</span>
                </Link>
                <Link
                  href="/workspace"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ borderColor: "var(--dp-border)" }}
                  className="discover-focus-ring inline-flex min-h-[44px] items-center rounded-xl border px-3 py-2 text-xs font-semibold"
                >
                  Saved Workspace
                </Link>
                {isStaff && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    style={{ borderColor: "var(--dp-border)" }}
                    className="discover-focus-ring inline-flex min-h-[44px] items-center rounded-xl border px-3 py-2 text-xs font-semibold"
                  >
                    Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signOut("/");
                  }}
                  style={{ borderColor: "var(--dp-border)" }}
                  className="discover-focus-ring inline-flex min-h-[44px] items-center rounded-xl border px-3 py-2 text-xs font-semibold opacity-80"
                >
                  {t("nav.sign_out")}
                </button>
              </div>
            ) : (
              <Link
                href={loginHref}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  borderColor: "var(--dp-border-strong)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex min-h-[44px] items-center rounded-full border px-4 py-2 text-sm font-semibold"
              >
                {signInLabel}
              </Link>
            )}
          </div>
          </div>
        </div>
      </div>
      {!mobileMenuOpen && <nav ref={shortcutsRef} aria-label="Quick navigation" className="dp-shortcuts xl:hidden">
        {primaryLinks.map(item => <Link key={item.href} href={item.href}
          aria-current={item.active ? "page" : undefined} className="discover-focus-ring">
          {locale === "pa" ? item.labelPa : item.labelEn}
        </Link>)}
      </nav>}
    </Frame>
  );
}
