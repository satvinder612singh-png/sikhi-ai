import { NextRequest, NextResponse } from "next/server";
import { sanitizeImageUrl } from "@/lib/storage-safety";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedSessionUser,
  serializeTimestamp,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface SikhInterestPostRecord {
  id: string;
  author_id: string | null;
  author_name: string;
  author_handle: string | null;
  title: string;
  description: string;
  category: string;
  gurmukhi_calligraphy: string | null;
  image_url: string | null;
  likes_count: number;
  created_at: string;
}

function docToPost(
  id: string,
  data: Record<string, unknown>
): SikhInterestPostRecord {
  return {
    id: String(data.id || id),
    author_id: typeof data.author_id === "string" ? data.author_id : null,
    author_name: String(data.author_name || "Sangat Artist"),
    author_handle:
      typeof data.author_handle === "string" ? data.author_handle : null,
    title: String(data.title || "Untitled Artwork"),
    description: String(data.description || ""),
    category: String(data.category || "Sikh Art & Miniature"),
    gurmukhi_calligraphy:
      typeof data.gurmukhi_calligraphy === "string"
        ? data.gurmukhi_calligraphy
        : null,
    image_url: typeof data.image_url === "string" ? data.image_url : null,
    likes_count: Number(data.likes_count || 0),
    created_at: serializeTimestamp(data.created_at),
  };
}

export async function GET(req: NextRequest) {
  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, posts: [], nextCursor: null, hasMore: false },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const authorId = (req.nextUrl.searchParams.get("authorId") || "").trim();
  const limitParam = req.nextUrl.searchParams.get("limit");
  const cursorId = (req.nextUrl.searchParams.get("cursor") || "").trim();
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(Number(limitParam) || 50))
  );

  const isPublicFeed = !authorId;
  const cacheKey = `feed:${pageSize}:${cursorId || "start"}`;
  let cacheEpoch: number | null = null;
  if (isPublicFeed) {
    const { hit, epoch } = await getEpochValidatedPublicCache<{
      ok: true;
      posts: SikhInterestPostRecord[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("sikhinterest", cacheKey);
    cacheEpoch = epoch;
    if (hit) {
      return NextResponse.json(hit, {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }
  }

  try {
    let query: FirebaseFirestore.Query = db.collection("sikhinterest_posts");
    if (authorId) {
      query = query
        .where("author_id", "==", authorId)
        .orderBy("created_at", "desc");
    } else {
      query = query.orderBy("created_at", "desc");
    }

    if (cursorId) {
      const cursorSnap = await db
        .collection("sikhinterest_posts")
        .doc(cursorId)
        .get();
      if (cursorSnap.exists) {
        query = query.startAfter(cursorSnap);
      }
    }

    const snap = await query.limit(pageSize + 1).get();
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const nextCursor =
      hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;
    const posts = pageDocs.map((doc) =>
      docToPost(doc.id, doc.data() as Record<string, unknown>)
    );

    const payload = { ok: true as const, posts, nextCursor, hasMore };
    if (isPublicFeed) {
      setEpochValidatedPublicCache("sikhinterest", cacheKey, payload, cacheEpoch, 60_000);
    }

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": isPublicFeed
          ? "no-store, max-age=0"
          : "private, no-store, max-age=0",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: true,
        posts: [],
        warning:
          err instanceof Error ? err.message : "Could not read sikhinterest_posts.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

export async function POST(req: NextRequest) {
  const { user: currentUser } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized: Please sign in to upload artwork to SikhInterest.",
      },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const title = String(body.title || "").trim().slice(0, 180);
    const description = String(body.description || "").trim().slice(0, 3000);
    const category =
      String(body.category || "Sikh Art & Miniature").trim().slice(0, 80) ||
      "Sikh Art & Miniature";
    const gurmukhiCalligraphy = body.gurmukhi_calligraphy
      ? String(body.gurmukhi_calligraphy).trim().slice(0, 300)
      : null;
    const rawImageUrl =
      typeof body.image_url === "string" ? body.image_url.trim() : "";
    const imageUrl = rawImageUrl ? sanitizeImageUrl(rawImageUrl) || "" : "";
    if (rawImageUrl && !imageUrl) {
      return NextResponse.json(
        { ok: false, error: "Image must be a valid http(s) image URL." },
        { status: 400 }
      );
    }

    if (!title || !description) {
      return NextResponse.json(
        { ok: false, error: "Artwork title and description are required." },
        { status: 400 }
      );
    }

    const defaultName =
      String(body.author_name || "").trim() ||
      currentUser.email?.split("@")[0] ||
      "Sangat Artist";
    const defaultHandle =
      String(body.author_handle || "").trim() ||
      defaultName.toLowerCase().replace(/[^a-z0-9_]+/g, "_");

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const record: SikhInterestPostRecord = {
      id,
      author_id: currentUser.id,
      author_name: defaultName,
      author_handle: defaultHandle,
      title,
      description,
      category,
      gurmukhi_calligraphy: gurmukhiCalligraphy,
      image_url: imageUrl,
      likes_count: 0,
      created_at: nowIso,
    };

    const batch = db.batch();
    batch.set(
      db.collection("sikhinterest_posts").doc(id),
      {
        ...record,
        author_ref: db.collection("profiles").doc(currentUser.id),
        comments_count: 0,
        created_at: Timestamp.fromDate(new Date(nowIso)),
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "sikhinterest", "comments_counts");
    await batch.commit();

    clearLocalPublicContentCache("sikhinterest", "comments_counts");

    try {
      revalidatePath("/");
      revalidatePath("/sangat");
    } catch {
      // ignore
    }

    return NextResponse.json({ ok: true, post: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to upload artwork.",
      },
      { status: 500 }
    );
  }
}
