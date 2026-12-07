import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  MAX_COLLECTIONS_PER_USER,
  MAX_RESEARCH_DOC_BYTES,
  RESEARCH_COLLECTIONS_COL,
  cleanPlainText,
  estimateUtf8Bytes,
  sanitizeCollectionItems,
  sanitizeTagsList,
  slugifyCollectionTitle,
  type ResearchCollection,
  type ResearchItemKind,
} from "@/lib/research-studio";
import { invalidatePublicContentCache } from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function docToCollection(
  id: string,
  data: Record<string, unknown>
): ResearchCollection {
  const ownerUid = String(data.owner_uid || "");
  const ownerName = String(data.owner_name || "Researcher");
  const items = sanitizeCollectionItems(data.items, ownerUid, ownerName);
  const visibility: "private" | "public" =
    data.visibility === "public" ? "public" : "private";
  const rawFolders = Array.isArray(data.folders)
    ? data.folders
        .map((f) => cleanPlainText(String(f || ""), 60))
        .filter(Boolean)
    : ["General"];
  const folders = Array.from(new Set(["General", ...rawFolders])).slice(0, 20);

  return {
    id: String(data.id || id),
    slug: String(data.slug || id),
    owner_uid: ownerUid,
    owner_name: ownerName,
    owner_role: String(data.owner_role || "member"),
    title: cleanPlainText(data.title, 160) || "Untitled Collection",
    description: cleanPlainText(data.description, 1200),
    visibility,
    folders,
    tags: sanitizeTagsList(data.tags, 15),
    items,
    item_count: items.length,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const scope = searchParams.get("scope") || "public";
  const ownerUidParam = (searchParams.get("ownerUid") || "").trim();
  const slugParam = (searchParams.get("slug") || "").trim().toLowerCase();
  const qParam = (searchParams.get("q") || "").trim().toLowerCase();
  const tagParam = (searchParams.get("tag") || "").trim().toLowerCase();
  const kindParam = (searchParams.get("kind") || "").trim().toLowerCase() as ResearchItemKind | "";
  const limitRaw = Number(searchParams.get("limit") || 24);
  const pageLimit = Math.min(50, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 24));

  const auth = await getVerifiedUserWithRole(req);
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    if (slugParam) {
      const snap = await db
        .collection(RESEARCH_COLLECTIONS_COL)
        .where("slug", "==", slugParam)
        .limit(1)
        .get();

      if (snap.empty) {
        return NextResponse.json(
          { ok: false, error: "Research collection not found." },
          { status: 404 }
        );
      }

      const col = docToCollection(
        snap.docs[0].id,
        snap.docs[0].data() as Record<string, unknown>
      );
      const isOwner = Boolean(auth.user && auth.user.id === col.owner_uid);
      const canAccessPrivate = Boolean(isOwner || (auth.user && auth.isAdmin));
      if (col.visibility !== "public" && !canAccessPrivate) {
        return NextResponse.json(
          { ok: false, error: "Forbidden: Private research collection." },
          { status: 403 }
        );
      }
      if (col.visibility !== "public" && !isOwner && auth.user && auth.isAdmin) {
        await writeServerModerationLog({
          action: "research_private_collection_admin_read",
          targetType: "research_collection",
          targetId: col.id,
          reason: `Admin read private collection "${col.title}" (owner ${col.owner_uid})`,
          moderatorUid: auth.user.id,
          moderatorName: auth.user.email || auth.user.id,
          moderatorRole: auth.role,
        });
      }

      return NextResponse.json(
        { ok: true, collection: col },
        {
          headers: {
            "Cache-Control":
              col.visibility === "public"
                ? "public, max-age=30, stale-while-revalidate=60"
                : "private, no-store, max-age=0",
          },
        }
      );
    }

    if (scope === "mine") {
      if (!auth.user) {
        return NextResponse.json(
          { ok: false, error: "Unauthorized: Sign in required." },
          { status: 401 }
        );
      }
      const snap = await db
        .collection(RESEARCH_COLLECTIONS_COL)
        .where("owner_uid", "==", auth.user.id)
        .limit(MAX_COLLECTIONS_PER_USER)
        .get();

      let list = snap.docs.map((d) =>
        docToCollection(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
      list = filterCollections(list, qParam, tagParam, kindParam).slice(0, pageLimit);

      return NextResponse.json(
        { ok: true, collections: list },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const baseQuery = ownerUidParam
      ? db
          .collection(RESEARCH_COLLECTIONS_COL)
          .where("owner_uid", "==", ownerUidParam)
          .where("visibility", "==", "public")
          .limit(pageLimit)
      : db
          .collection(RESEARCH_COLLECTIONS_COL)
          .where("visibility", "==", "public")
          .limit(pageLimit);

    const snap = await baseQuery.get();
    let list = snap.docs
      .map((d) => docToCollection(d.id, d.data() as Record<string, unknown>))
      .filter((c) => c.visibility === "public");
    list.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    list = filterCollections(list, qParam, tagParam, kindParam);

    return NextResponse.json(
      { ok: true, collections: list },
      { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load research collections.",
      },
      { status: 500 }
    );
  }
}

function filterCollections(
  list: ResearchCollection[],
  q: string,
  tag: string,
  kind: ResearchItemKind | ""
): ResearchCollection[] {
  return list.filter((col) => {
    if (tag && !col.tags.includes(tag) && !col.items.some((i) => i.tags.includes(tag))) {
      return false;
    }
    if (kind && !col.items.some((i) => i.kind === kind)) {
      return false;
    }
    if (!q) return true;
    const matchMeta =
      col.title.toLowerCase().includes(q) ||
      col.description.toLowerCase().includes(q) ||
      col.owner_name.toLowerCase().includes(q);
    if (matchMeta) return true;
    return col.items.some(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        (item.gurmukhi_text || "").includes(q)
    );
  });
}

export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted from creating collections." },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const title = cleanPlainText(body.title, 160);
    if (!title) {
      return NextResponse.json(
        { ok: false, error: "Collection title is required." },
        { status: 400 }
      );
    }

    const existingMine = await db
      .collection(RESEARCH_COLLECTIONS_COL)
      .where("owner_uid", "==", auth.user.id)
      .limit(MAX_COLLECTIONS_PER_USER + 1)
      .get();

    if (existingMine.size >= MAX_COLLECTIONS_PER_USER) {
      return NextResponse.json(
        {
          ok: false,
          error: `Maximum of ${MAX_COLLECTIONS_PER_USER} research collections reached.`,
        },
        { status: 400 }
      );
    }

    const profileSnap = await db.collection("profiles").doc(auth.user.id).get();
    const ownerName =
      (profileSnap.exists && String(profileSnap.data()?.display_name || "").trim()) ||
      auth.user.email?.split("@")[0] ||
      "Sangat Researcher";

    const id = `rcol_${crypto.randomUUID().slice(0, 12)}`;
    const slug = slugifyCollectionTitle(title, id.slice(-6));
    const items = sanitizeCollectionItems(body.items, auth.user.id, ownerName);
    const visibility: "private" | "public" =
      body.visibility === "public" ? "public" : "private";
    const folders = Array.from(
      new Set([
        "General",
        ...(Array.isArray(body.folders)
          ? body.folders.map((f) => cleanPlainText(String(f || ""), 60)).filter(Boolean)
          : []),
      ])
    ).slice(0, 20);
    const nowIso = new Date().toISOString();
    const nowTs = Timestamp.fromDate(new Date(nowIso));

    const payload: ResearchCollection = {
      id,
      slug,
      owner_uid: auth.user.id,
      owner_name: ownerName,
      owner_role: auth.role,
      title,
      description: cleanPlainText(body.description, 1200),
      visibility,
      folders,
      tags: sanitizeTagsList(body.tags, 15),
      items,
      item_count: items.length,
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (estimateUtf8Bytes(payload) > MAX_RESEARCH_DOC_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Collection payload exceeds 500 KB safety limit." },
        { status: 413 }
      );
    }

    await db
      .collection(RESEARCH_COLLECTIONS_COL)
      .doc(id)
      .set({
        ...payload,
        created_at: nowTs,
        updated_at: nowTs,
      });

    await writeServerModerationLog({
      action: "research_collection_created",
      targetType: "research_collection",
      targetId: id,
      reason: `Created ${visibility} research collection "${title}"`,
      moderatorUid: auth.user.id,
      moderatorName: ownerName,
      moderatorRole: auth.role,
    });

    await invalidatePublicContentCache("universal_search");
    return NextResponse.json({ ok: true, collection: payload }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not create collection.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted." },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Collection id is required." },
        { status: 400 }
      );
    }

    const ref = db.collection(RESEARCH_COLLECTIONS_COL).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "Research collection not found." },
        { status: 404 }
      );
    }

    const existing = docToCollection(
      snap.id,
      snap.data() as Record<string, unknown>
    );
    if (existing.owner_uid !== auth.user.id && !auth.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Forbidden: Only the collection owner or a Founder can edit this collection.",
        },
        { status: 403 }
      );
    }

    const nextTitle =
      typeof body.title === "string"
        ? cleanPlainText(body.title, 160) || existing.title
        : existing.title;
    const nextDesc =
      typeof body.description === "string"
        ? cleanPlainText(body.description, 1200)
        : existing.description;
    const nextVis: "private" | "public" =
      body.visibility === "public" || body.visibility === "private"
        ? body.visibility
        : existing.visibility;
    const nextFolders = Array.isArray(body.folders)
      ? Array.from(
          new Set([
            "General",
            ...body.folders
              .map((f) => cleanPlainText(String(f || ""), 60))
              .filter(Boolean),
          ])
        ).slice(0, 20)
      : existing.folders;
    const nextTags =
      body.tags !== undefined ? sanitizeTagsList(body.tags, 15) : existing.tags;
    const nextItems =
      body.items !== undefined
        ? sanitizeCollectionItems(body.items, existing.owner_uid, existing.owner_name)
        : existing.items;

    const nowIso = new Date().toISOString();
    const updated: ResearchCollection = {
      ...existing,
      title: nextTitle,
      description: nextDesc,
      visibility: nextVis,
      folders: nextFolders,
      tags: nextTags,
      items: nextItems,
      item_count: nextItems.length,
      updated_at: nowIso,
    };

    if (estimateUtf8Bytes(updated) > MAX_RESEARCH_DOC_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Updated collection exceeds 500 KB limit." },
        { status: 413 }
      );
    }

    await ref.set(
      {
        ...updated,
        created_at: snap.data()?.created_at || Timestamp.now(),
        updated_at: Timestamp.fromDate(new Date(nowIso)),
      },
      { merge: true }
    );

    if (existing.visibility === "private" && existing.owner_uid !== auth.user.id && auth.isAdmin) {
      await writeServerModerationLog({
        action: "research_private_collection_admin_override",
        targetType: "research_collection",
        targetId: id,
        reason: `Admin modified private collection "${existing.title}" (owner ${existing.owner_uid})`,
        moderatorUid: auth.user.id,
        moderatorName: auth.user.email || auth.user.id,
        moderatorRole: auth.role,
      });
    }

    await invalidatePublicContentCache("universal_search");
    return NextResponse.json({ ok: true, collection: updated });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not update collection.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Collection id is required." },
      { status: 400 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const ref = db.collection(RESEARCH_COLLECTIONS_COL).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "Research collection not found." },
        { status: 404 }
      );
    }
    const ownerUid = String(snap.data()?.owner_uid || "");
    const existingVis = String(snap.data()?.visibility || "private");
    if (ownerUid !== auth.user.id && !auth.isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only the owner or Founder can delete this collection." },
        { status: 403 }
      );
    }
    await ref.delete();
    await writeServerModerationLog({
      action:
        existingVis === "private" && ownerUid !== auth.user.id && auth.isAdmin
          ? "research_private_collection_admin_delete"
          : "research_collection_deleted",
      targetType: "research_collection",
      targetId: id,
      reason:
        ownerUid !== auth.user.id
          ? `Admin deleted private collection (owner ${ownerUid})`
          : "Deleted research collection",
      moderatorUid: auth.user.id,
      moderatorName: auth.user.email || auth.user.id,
      moderatorRole: auth.role,
    });
    await invalidatePublicContentCache("universal_search");
    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not delete collection.",
      },
      { status: 500 }
    );
  }
}
