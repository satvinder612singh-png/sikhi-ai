import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  DEFAULT_SITE_APPEARANCE,
  type BackgroundEffectId,
  type CardSurfaceStyle,
  type EffectIntensityId,
  type FeaturedAccentId,
  type FontStyleId,
  type GurmukhiFontId,
  type SiteAppearanceSettings,
  type SiteDefaultThemeId,
  type SiteFontScaleId,
  type SitePageTransitionId,
  type WatermarkPositionId,
} from "@/lib/admin-command";
import { sanitizeSafeExternalUrl } from "@/lib/citations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_ACCENTS = new Set<FeaturedAccentId>([
  "gold",
  "indigo",
  "emerald",
  "saffron",
  "crimson",
]);
const VALID_SURFACES = new Set<CardSurfaceStyle>([
  "glass",
  "solid",
  "subtle-border",
]);
const VALID_THEMES = new Set<SiteDefaultThemeId>([
  "ivory",
  "parchment",
  "indigo",
  "emerald",
  "sapphire",
  "obsidian",
]);
const VALID_FONT_SCALES = new Set<SiteFontScaleId>([
  "compact",
  "standard",
  "comfortable",
]);
const VALID_TRANSITIONS = new Set<SitePageTransitionId>([
  "fade",
  "slide",
  "none",
]);
const VALID_BG_EFFECTS = new Set<BackgroundEffectId>([
  "minimal",
  "aurora",
  "watermark",
  "ambient_glow",
  "pure_oled",
  "off",
]);
const VALID_WM_POSITIONS = new Set<WatermarkPositionId>([
  "center",
  "top_right",
  "bottom_right",
]);
const VALID_INTENSITIES = new Set<EffectIntensityId>([
  "subtle",
  "balanced",
  "rich",
]);
const VALID_FONT_STYLES = new Set<FontStyleId>(["sans", "serif"]);
const VALID_GURMUKHI_FONTS = new Set<GurmukhiFontId>(["noto", "classic"]);

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function sanitizeHexColor(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  return null;
}

function sanitizeAnnouncementLink(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return sanitizeSafeExternalUrl(trimmed) || "";
}

function normalizeAppearanceDoc(
  raw: Record<string, unknown> | undefined | null
): SiteAppearanceSettings {
  if (!raw) return { ...DEFAULT_SITE_APPEARANCE };
  const accent = String(raw.featured_accent || "gold") as FeaturedAccentId;
  const surface = String(raw.card_surface_style || "glass") as CardSurfaceStyle;
  const defTheme = String(raw.default_theme || "ivory") as SiteDefaultThemeId;
  const fontScale = String(raw.font_scale || "standard") as SiteFontScaleId;
  const transition = String(
    raw.page_transition || "fade"
  ) as SitePageTransitionId;

  const bgEffect = String(
    raw.background_effect || "watermark"
  ) as BackgroundEffectId;
  const wmPos = String(raw.watermark_position || "bottom_right") as WatermarkPositionId;
  const intensity = String(raw.effect_intensity || "subtle") as EffectIntensityId;
  const uiFont = String(raw.ui_font || "sans") as FontStyleId;
  const headingFont = String(raw.heading_font || "serif") as FontStyleId;
  const readingFont = String(raw.reading_font || "serif") as FontStyleId;
  const gurmukhiFont = String(raw.gurmukhi_font || "noto") as GurmukhiFontId;

  return {
    announcement_enabled: Boolean(raw.announcement_enabled),
    announcement_text:
      typeof raw.announcement_text === "string"
        ? raw.announcement_text.trim().slice(0, 280)
        : "",
    announcement_link: sanitizeAnnouncementLink(raw.announcement_link),
    featured_accent: VALID_ACCENTS.has(accent) ? accent : "gold",
    card_surface_style: VALID_SURFACES.has(surface) ? surface : "glass",
    default_theme: VALID_THEMES.has(defTheme) ? defTheme : "ivory",
    font_scale: VALID_FONT_SCALES.has(fontScale) ? fontScale : "standard",
    page_transition: VALID_TRANSITIONS.has(transition) ? transition : "fade",
    background_effect: VALID_BG_EFFECTS.has(bgEffect) ? bgEffect : "watermark",
    watermark_opacity: clampNum(raw.watermark_opacity, 0.02, 0.28, 0.12),
    watermark_scale: clampNum(raw.watermark_scale, 0.7, 1.6, 1.0),
    watermark_position: VALID_WM_POSITIONS.has(wmPos) ? wmPos : "bottom_right",
    effect_intensity: VALID_INTENSITIES.has(intensity) ? intensity : "subtle",
    ui_font: VALID_FONT_STYLES.has(uiFont) ? uiFont : "sans",
    heading_font: VALID_FONT_STYLES.has(headingFont) ? headingFont : "serif",
    reading_font: VALID_FONT_STYLES.has(readingFont) ? readingFont : "serif",
    gurmukhi_font: VALID_GURMUKHI_FONTS.has(gurmukhiFont) ? gurmukhiFont : "noto",
    custom_bg_color: sanitizeHexColor(raw.custom_bg_color),
    custom_card_color: sanitizeHexColor(raw.custom_card_color),
    custom_text_color: sanitizeHexColor(raw.custom_text_color),
    version: Number.isFinite(Number(raw.version)) ? Number(raw.version) : 0,
    updated_by: typeof raw.updated_by === "string" ? raw.updated_by : undefined,
    updated_at: raw.updated_at ? serializeTimestamp(raw.updated_at) : undefined,
  };
}

/** The public GET must not reveal which staff member last edited settings. */
function toPublicSettings(settings: SiteAppearanceSettings): SiteAppearanceSettings {
  return { ...settings, updated_by: undefined };
}

/**
 * GET /api/admin/appearance
 * Publicly readable, epoch-validated site appearance settings from `site_settings/appearance`.
 */
export async function GET(req: NextRequest) {
  const bypassCache = req.nextUrl.searchParams.get("fresh") === "1";

  if (!bypassCache) {
    const { hit } = await getEpochValidatedPublicCache<SiteAppearanceSettings>(
      "appearance",
      "site_appearance"
    );
    if (hit) {
      return NextResponse.json(
        { ok: true, settings: toPublicSettings(hit) },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, settings: { ...DEFAULT_SITE_APPEARANCE }, fallback: true },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    const { epoch } = await getEpochValidatedPublicCache<SiteAppearanceSettings>(
      "appearance",
      "site_appearance"
    );
    const snap = await db.collection("site_settings").doc("appearance").get();
    const settings = normalizeAppearanceDoc(
      snap.exists ? (snap.data() as Record<string, unknown>) : null
    );
    setEpochValidatedPublicCache(
      "appearance",
      "site_appearance",
      settings,
      epoch,
      300_000
    );
    return NextResponse.json(
      { ok: true, settings: toPublicSettings(settings) },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error(
      "[/api/admin/appearance] read failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { ok: false, error: "Could not read site appearance settings." },
      { status: 503 }
    );
  }
}

/**
 * POST /api/admin/appearance
 * Strictly Founder-only (verified email + authoritative Founder identity).
 * Persists `site_settings/appearance` with optimistic concurrency control
 * (`expectedVersion`), reads the saved document back from Firestore to verify
 * persistence, bumps the `appearance` cache epoch, and writes an audit log.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      {
        ok: false,
        error: auth.user.emailVerified
          ? "Forbidden: Only verified Founders can modify global site appearance."
          : "Forbidden: Please verify your Founder email address before saving global appearance settings.",
      },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Service temporarily unavailable." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const docRef = db.collection("site_settings").doc("appearance");
  try {
    const existingSnap = await docRef.get();
    const existing = normalizeAppearanceDoc(
      existingSnap.exists
        ? (existingSnap.data() as Record<string, unknown>)
        : null
    );
    const currentVersion = existing.version ?? 0;

    if (
      typeof body.expectedVersion === "number" &&
      Number.isFinite(body.expectedVersion) &&
      body.expectedVersion !== currentVersion
    ) {
      return NextResponse.json(
        {
          ok: false,
          conflict: true,
          error:
            "Another administrator saved newer appearance settings. Reloaded the latest Firebase configuration.",
          latestSettings: existing,
        },
        { status: 409 }
      );
    }

    const nextNormalized = normalizeAppearanceDoc({
      ...existing,
      ...body,
    });
    const nextVersion = currentVersion + 1;
    const nowTs = Timestamp.now();
    const actorName = auth.user.email || auth.user.id;

    const batch = db.batch();
    batch.set(
      docRef,
      {
        announcement_enabled: nextNormalized.announcement_enabled,
        announcement_text: nextNormalized.announcement_text,
        announcement_link: nextNormalized.announcement_link,
        featured_accent: nextNormalized.featured_accent,
        card_surface_style: nextNormalized.card_surface_style,
        default_theme: nextNormalized.default_theme,
        font_scale: nextNormalized.font_scale,
        page_transition: nextNormalized.page_transition,
        background_effect: nextNormalized.background_effect,
        watermark_opacity: nextNormalized.watermark_opacity,
        watermark_scale: nextNormalized.watermark_scale,
        watermark_position: nextNormalized.watermark_position,
        effect_intensity: nextNormalized.effect_intensity,
        ui_font: nextNormalized.ui_font,
        heading_font: nextNormalized.heading_font,
        reading_font: nextNormalized.reading_font,
        gurmukhi_font: nextNormalized.gurmukhi_font,
        custom_bg_color: nextNormalized.custom_bg_color ?? null,
        custom_card_color: nextNormalized.custom_card_color ?? null,
        custom_text_color: nextNormalized.custom_text_color ?? null,
        version: nextVersion,
        updated_by: actorName,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "appearance");
    await batch.commit();
    clearLocalPublicContentCache("appearance");

    // Read-back verification from Firestore
    const verifiedSnap = await docRef.get();
    const persisted = normalizeAppearanceDoc(
      verifiedSnap.exists
        ? (verifiedSnap.data() as Record<string, unknown>)
        : null
    );

    if (!verifiedSnap.exists || persisted.version !== nextVersion) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Appearance write could not be verified on read-back from Firebase.",
        },
        { status: 503 }
      );
    }

    await writeServerModerationLog({
      action: "appearance_update",
      targetType: "site_settings",
      targetId: "appearance",
      reason: `Updated appearance (theme=${persisted.default_theme}, accent=${persisted.featured_accent}, surface=${persisted.card_surface_style}, font=${persisted.font_scale}, transition=${persisted.page_transition}, v${persisted.version})`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({
      ok: true,
      verified: true,
      settings: persisted,
    });
  } catch (err) {
    console.error(
      "[/api/admin/appearance] save failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { ok: false, error: "Could not save site appearance. Please try again." },
      { status: 503 }
    );
  }
}
