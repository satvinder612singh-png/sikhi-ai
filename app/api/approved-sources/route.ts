import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import {
  isDisallowedInstitutionalDomain,
  listApprovedSources,
  normalizeDomain,
  removeApprovedSource,
  saveApprovedSource,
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

export async function GET() {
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
  setEpochValidatedPublicCache("sources", "list", payload, epoch, 60_000);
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

  const result = await removeApprovedSource(idOrDomain);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "Failed to remove source." },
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
    { ok: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
