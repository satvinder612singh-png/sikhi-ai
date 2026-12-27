import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import {
  isDisallowedInstitutionalDomain,
  listAllSources,
  listApprovedSources,
  normalizeDomain,
  saveApprovedSource,
  setSourceActive,
  type ApprovedSourceRecord,
} from "@/lib/articles-store";
import { isBlockedHostOrIp } from "@/lib/proxy-security";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import {
  getEpochValidatedPublicCache,
  invalidatePublicContentCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // The full list, with the websites that were taken off, is for the Founder only.
  if (new URL(req.url).searchParams.get("all") === "1") {
    const denial = await sourceManagementDenial(req);
    if (denial) return denial;
    const all = await listAllSources();
    if (all.backend === "unavailable") return NextResponse.json({ ok: false, error: "The list could not be read. Try again in a moment." }, { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } });
    return NextResponse.json({ ok: true, ...all }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }
  const { hit: cached, epoch } = await getEpochValidatedPublicCache<{
    ok: true;
    backend: string;
    count: number;
    sources: ApprovedSourceRecord[];
  }>("sources", "list");
  if (cached) {
    const safeSources = cached.sources.filter(
      (s) => !isDisallowedInstitutionalDomain(s.domain) && !isDisallowedInstitutionalDomain(s.url) && (!s.rss_url || !isDisallowedInstitutionalDomain(s.rss_url))
    );
    return NextResponse.json(
      { ...cached, count: safeSources.length, sources: safeSources },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }

  const { sources, backend } = await listApprovedSources();
  const payload = {
    ok: true as const,
    backend,
    count: sources.length,
    sources,
  };
  if (backend !== "unavailable") setEpochValidatedPublicCache("sources", "list", payload, epoch, 60_000);
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

async function sourceManagementDenial(req: Request) {
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: "Verified sign-in required." }, { status: 401 });
  }
  if (!auth.user.emailVerified || !auth.isAdmin || auth.isRestricted) {
    return NextResponse.json({ ok: false, error: "Only the verified Founder can manage approved scholarly sources." }, { status: 403 });
  }
  return null;
}

function sourceUrl(value: string): URL | null {
  if (!value || value.length > 1000) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        isBlockedHostOrIp(url.hostname) || !url.hostname.includes(".") ||
        isDisallowedInstitutionalDomain(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const denial = await sourceManagementDenial(req);
  if (denial) return denial;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const name = String(body.name || "").trim().slice(0, 120);
  const rawUrl = String(body.url || body.domain || "").trim();
  const parsedSource = sourceUrl(rawUrl.includes("://") ? rawUrl : "https://" + rawUrl);
  const domain = parsedSource ? normalizeDomain(parsedSource.hostname) : "";

  if (!name || !parsedSource || !domain) {
    return NextResponse.json(
      { ok: false, error: "Enter a name and a public HTTPS source outside institutional presets." },
      { status: 400 }
    );
  }
  const rssUrlRaw = String(body.rss_url || "").trim();
  const rssUrl = rssUrlRaw ? sourceUrl(rssUrlRaw) : null;
  if (rssUrlRaw && !rssUrl) {
    return NextResponse.json({ ok: false, error: "Enter a public HTTPS feed outside institutional presets." }, { status: 400 });
  }

  const record: ApprovedSourceRecord = {
    id: crypto.randomUUID(),
    name,
    domain,
    url: parsedSource.href,
    rss_url: rssUrl?.href || null,
    description:
      String(body.description || "").trim().slice(0, 500) ||
      `Verified Sikh educational source (${domain}).`,
    category: String(body.category || "").trim().slice(0, 80) || "Sikh Scholarship",
    is_active: true,
    created_at: new Date().toISOString(),
  };

  const result = await saveApprovedSource(record);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "Failed to save approved source." },
      { status: 500 }
    );
  }
  invalidatePublicContentCache("sources");

  try {
    revalidatePath("/articles");
    revalidatePath("/studio");
    revalidatePath("/admin");
    revalidatePath("/news");
  } catch {
    // ignore
  }

  return NextResponse.json(
    { ok: true, source: result.source },
    { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function DELETE(req: Request) {
  const denial = await sourceManagementDenial(req);
  if (denial) return denial;

  const { searchParams } = new URL(req.url);
  const idOrDomain = (searchParams.get("id") || searchParams.get("domain") || "").trim();
  if (!idOrDomain) {
    return NextResponse.json(
      { ok: false, error: "Provide id or domain to remove." },
      { status: 400 }
    );
  }

  return change(idOrDomain, false);
}

/** Puts a website back after it was taken off. */
export async function PATCH(req: Request) {
  const denial = await sourceManagementDenial(req);
  if (denial) return denial;
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null, id = typeof body?.id === "string" ? body.id.trim().slice(0, 200) : "";
  if (!id) return NextResponse.json({ ok: false, error: "Say which website to put back." }, { status: 400 });
  return change(id, true);
}

async function change(idOrDomain: string, active: boolean) {
  const result = await setSourceActive(idOrDomain, active);
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error || "The change could not be saved." }, { status: result.missing ? 404 : 500 });
  invalidatePublicContentCache("sources");

  try {
    revalidatePath("/articles");
    revalidatePath("/studio");
    revalidatePath("/admin");
    revalidatePath("/news");
  } catch {
    // ignore
  }

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
