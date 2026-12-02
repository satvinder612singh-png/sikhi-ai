import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Timestamp } from "firebase-admin/firestore";
import {
  getAdminStorage,
  getSafeAdminDb,
  getVerifiedSessionUser,
  verifyFounderAdminHeader,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
} from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SITE_STATE_KEY = "learnsikhi_global_site_frames_v1";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isHeaderAdmin = verifyFounderAdminHeader(req);
  const isAdmin = isHeaderAdmin || isSessionAdmin;

  if (!currentUser && !isHeaderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to delete posts." },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  const { id } = await context.params;
  const rawId = decodeURIComponent(id || "").trim();
  if (!rawId) {
    return NextResponse.json(
      { ok: false, error: "Missing post id." },
      { status: 400 }
    );
  }

  const bareId = rawId.replace(/^(link|essay|visual):/, "");

  try {
    // 1. Delete from Firestore sikhinterest_posts if present
    const postRef = db.collection("sikhinterest_posts").doc(bareId);
    const postSnap = await postRef.get();

    if (postSnap.exists) {
      const dedicatedPost = (postSnap.data() || {}) as Record<string, unknown>;
      const isAuthor =
        Boolean(currentUser?.id) &&
        dedicatedPost.author_id === currentUser?.id;
      if (!isAdmin && !isAuthor) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Forbidden: Only the author or an admin can delete this post.",
          },
          { status: 403 }
        );
      }
      const batch = db.batch();
      batch.delete(postRef);
      addCacheEpochBumpToBatch(db, batch, "sikhinterest", "comments_counts");
      await batch.commit();
      clearLocalPublicContentCache("sikhinterest", "comments_counts");

      if (typeof dedicatedPost.image_url === "string") {
        try {
          const bucket = getAdminStorage().bucket();
          const fbMatch = dedicatedPost.image_url.match(/\/o\/([^?]+)/);
          const gcsMatch = dedicatedPost.image_url.match(
            /storage\.googleapis\.com\/[^/]+\/(.+?)(?:\?|$)/
          );
          const objectPath = fbMatch
            ? decodeURIComponent(fbMatch[1])
            : gcsMatch
              ? decodeURIComponent(gcsMatch[1])
              : null;
          if (objectPath) {
            await bucket.file(objectPath).delete({ ignoreNotFound: true });
          }
        } catch {
          // Non-fatal storage cleanup error
        }
      }
    } else if (!isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Forbidden: Admin privileges required to delete legacy community posts.",
        },
        { status: 403 }
      );
    }

    // 2. Clean up any legacy entries in site_state/{SITE_STATE_KEY}
    const stateRef = db.collection("site_state").doc(SITE_STATE_KEY);
    const stateSnap = await stateRef.get();
    const rowVal = stateSnap.exists ? stateSnap.data()?.value : null;

    if (rowVal && typeof rowVal === "object") {
      const currentVal = rowVal as Record<string, unknown>;
      const filterArray = (arr: unknown): unknown[] => {
        if (!Array.isArray(arr)) return [];
        return arr.filter((item) => {
          if (!item || typeof item !== "object") return true;
          const itemId = String((item as Record<string, unknown>).id || "");
          return itemId !== bareId && itemId !== rawId;
        });
      };

      const existingCustomPosts =
        currentVal.customPosts && typeof currentVal.customPosts === "object"
          ? (currentVal.customPosts as Record<string, unknown>)
          : {};

      const nextValue = {
        ...currentVal,
        customPosts: {
          ...existingCustomPosts,
          links: filterArray(existingCustomPosts.links),
          blogs: filterArray(existingCustomPosts.blogs),
          pins: filterArray(existingCustomPosts.pins),
        },
      };

      await stateRef.set(
        {
          key: SITE_STATE_KEY,
          value: nextValue,
          updated_at: Timestamp.now(),
        },
        { merge: true }
      );
    }

    try {
      revalidatePath("/");
      revalidatePath("/sangat");
      revalidatePath("/admin");
    } catch {
      // ignore
    }

    return NextResponse.json(
      { ok: true, deletedId: bareId },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to delete post.",
      },
      { status: 500 }
    );
  }
}
