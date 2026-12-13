import { NextResponse } from "next/server";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import {
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  formatEventDateLabel,
  type SamagamFlyerRecord,
} from "@/lib/samagam-flyers";
import type { UniversalSearchItem } from "@/lib/universal-search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/search
 * Returns epoch-cached PUBLIC dynamic entries for Universal Search.
 * Strictly excludes unpublished drafts, pending review submissions,
 * hidden items, private research collections, and private user details.
 */
export async function GET() {
  const { hit, epoch } = await getEpochValidatedPublicCache<{
    ok: true;
    items: UniversalSearchItem[];
    updatedAt: string;
  }>("universal_search", "public_index");

  if (hit) {
    return NextResponse.json(hit, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  }

  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, items: [], updatedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    const [
      articlesSnap,
      collectionsSnap,
      qnaSnap,
      kirtanSnap,
      flyersSnap,
      librarySnap,
      researchersSnap,
      circlesSnap,
    ] = await Promise.all([
      db.collection("articles").where("status", "==", "published").limit(35).get(),
      db.collection("research_collections").where("visibility", "==", "public").limit(35).get(),
      db.collection("sangat_questions").limit(35).get(),
      db.collection("kirtan_tracks").where("status", "==", "published").limit(35).get(),
      db.collection("samagam_flyers").limit(30).get(),
      db.collection("puratan_library").where("status", "==", "approved").limit(30).get(),
      // Only members who opted into the Sangat directory can appear in search.
      db.collection("profiles").where("directory_listed", "==", true).limit(60).get(),
      db.collection("study_circles").where("visibility", "==", "public").limit(25).get(),
    ]);

    const items: UniversalSearchItem[] = [];

    for (const doc of articlesSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      if (d.status !== "published") continue;
      const slug = String(d.slug || doc.id);
      const author = String(d.author_name || "Contributor");
      const tier = d.publication_tier === "scholarly" ? "primary" : "secondary";
      items.push({
        id: `pub-art-${doc.id}`,
        category: "research",
        title: String(d.title || "SikhStacks Essay"),
        author,
        subtitle: `${String(d.category || "Article")} · ${author} — ${String(d.summary_short || "")}`,
        href: `/articles/${encodeURIComponent(slug)}`,
        sourceType: tier,
        keywords: Array.isArray(d.tags) ? d.tags.map(String).join(" ") : "",
        badge: d.publication_tier === "scholarly" ? "Scholarly Publication" : "SikhStacks",
      });
    }

    for (const doc of collectionsSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      if (d.visibility !== "public") continue;
      const slug = String(d.slug || doc.id);
      const ownerName = String(d.owner_name || "Researcher");
      items.push({
        id: `pub-col-${doc.id}`,
        category: "research",
        title: String(d.title || "Public Research Collection"),
        author: ownerName,
        subtitle: `Public Collection · ${ownerName} (${Number(d.item_count || 0)} items) — ${String(d.description || "")}`,
        href: `/research/collections/${encodeURIComponent(slug)}`,
        sourceType: "primary",
        keywords: Array.isArray(d.tags) ? d.tags.map(String).join(" ") : "",
        badge: "Collection",
      });
    }

    for (const doc of qnaSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      if (d.is_hidden === true) continue;
      const author = String(d.author_name || "Sangat Member");
      items.push({
        id: `pub-qna-${doc.id}`,
        category: "qna",
        title: String(d.title || "Sangat Q&A Question"),
        author,
        subtitle: `${String(d.category || "Q&A")} · ${Number(d.answers_count || 0)} answers — ${String(d.body || "").slice(0, 120)}`,
        href: `/qna?q=${encodeURIComponent(String(d.title || ""))}`,
        sourceType: d.has_scholar_answer === true ? "primary" : "community",
        keywords: Array.isArray(d.tags) ? d.tags.map(String).join(" ") : "",
        badge: d.has_scholar_answer === true ? "Scholar Answered" : "Sangat Q&A",
      });
    }

    for (const doc of kirtanSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      if (d.is_hidden === true || d.status !== "published") continue;
      const ragi = String(d.ragi || d.artist || "Puratan Kirtan");
      items.push({
        id: `pub-kirtan-${doc.id}`,
        category: "kirtan",
        title: String(d.title || "Shabad Kirtan"),
        author: ragi,
        subtitle: `Kirtan Recording · ${ragi}${d.raag ? ` · Raag ${String(d.raag)}` : ""}`,
        href: "/granths#granths-playlist-canvas",
        sourceType: "primary",
        keywords: `${String(d.raag || "")} kirtan recording ${ragi}`,
        badge: "Kirtan",
      });
    }

    for (const doc of flyersSnap.docs) {
      const x = doc.data() as Partial<SamagamFlyerRecord> & Record<string, unknown>;
      items.push({
        id: `pub-flyer-${doc.id}`,
        category: "news",
        title: String(x.title || "Samagam Event"),
        author: String(x.organizer_name || ""),
        subtitle: `${formatEventDateLabel(String(x.event_date || ""))} · ${String(x.venue || "")}, ${String(x.city || "")}, ${String(x.country || "")}`,
        href: `/news?flyer=${encodeURIComponent(String(x.id || doc.id))}`,
        sourceType: "community",
        keywords: Array.isArray(x.tags) ? x.tags.map(String).join(" ") : "",
        badge: String(x.category || "Samagam"),
      });
    }

    for (const doc of librarySnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      if (d.status !== "approved") continue;
      items.push({
        id: `pub-lib-${doc.id}`,
        category: "gurbani",
        title: String(d.title_english || "Historical Work"),
        gurmukhi: typeof d.title_gurmukhi === "string" ? d.title_gurmukhi : undefined,
        author: String(d.author || ""),
        subtitle: `${String(d.author || "Classical Attribution")} · ${String(d.composition_date || "")}`,
        href: d.supports_live_ang_reader && d.default_ang ? `/granths?ang=${Number(d.default_ang)}` : "/granths",
        sourceType: "primary",
        keywords: `${String(d.category || "")} ${String(d.language_script || "")}`,
        badge: "Granth Library",
      });
    }

    for (const doc of researchersSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      const role = String(d.role || "");
      if (d.directory_listed !== true || (role !== "scholar" && role !== "founder")) continue;
      const name = String(d.display_name || d.username || "Verified Researcher");
      items.push({
        id: `pub-res-${doc.id}`,
        category: "researchers",
        title: name,
        author: name,
        subtitle: `${role === "founder" ? "Founder & Curator" : "Verified Scholar"}${d.research_interests ? ` · ${String(d.research_interests).slice(0, 90)}` : ""}`,
        href: `/u/${encodeURIComponent(doc.id)}`,
        sourceType: "editorial",
        keywords: `${String(d.research_interests || "")} ${String(d.languages_scripts || "")} ${String(d.orcid_id || "")}`,
        badge: role === "founder" ? "Founder" : "Verified Scholar",
      });
    }

    for (const doc of circlesSnap.docs) {
      const d = doc.data() as Record<string, unknown>;
      if (d.visibility !== "public") continue;
      items.push({
        id: `pub-circle-${doc.id}`,
        category: "pages",
        title: String(d.title || "Sangat Study Circle"),
        author: String(d.host_name || "Sangat Host"),
        subtitle: `Public Study Circle · ${String(d.category || "study").replace(/_/g, " ")} — ${String(d.description || "").slice(0, 100)}`,
        href: `/circles?id=${encodeURIComponent(doc.id)}`,
        sourceType: "community",
        keywords: `${String(d.category || "")} study circle ${Array.isArray(d.tags) ? d.tags.map(String).join(" ") : ""}`,
        badge: "Study Circle",
      });
    }

    const payload = {
      ok: true as const,
      items,
      updatedAt: new Date().toISOString(),
    };

    setEpochValidatedPublicCache("universal_search", "public_index", payload, epoch, 120_000);
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch {
    return NextResponse.json(
      { ok: true, items: [], updatedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
