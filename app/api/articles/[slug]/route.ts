import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  deleteArticleBySlugOrId,
  getArticleBySlug,
  upsertArticleRecord,
  verifyFounderAdminHeader,
  type ArticleStatus,
} from "@/lib/articles-store";
import {
  getAdminStorage,
  getVerifiedSessionUser,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function tryDeleteStorageImage(imageUrl?: string | null) {
  if (!imageUrl || typeof imageUrl !== "string") return;
  try {
    const bucket = getAdminStorage().bucket();
    // Match Firebase Storage download URLs or GCS public URLs
    const fbMatch = imageUrl.match(/\/o\/([^?]+)/);
    const gcsMatch = imageUrl.match(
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
    // Non-fatal if storage object was already removed
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isAdmin = isSessionAdmin || verifyFounderAdminHeader(req);
  const { searchParams } = new URL(req.url);
  const wantsPreview = searchParams.get("preview") === "true";

  const article = await getArticleBySlug(slug, isAdmin || wantsPreview);
  if (!article) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  if (article.status !== "published") {
    const isAuthor = Boolean(
      currentUser?.id && article.author_id && currentUser.id === article.author_id
    );
    if (!isAdmin && !isAuthor) {
      return NextResponse.json(
        { ok: false, error: "Article not found." },
        { status: 404 }
      );
    }
  }

  return NextResponse.json(
    { ok: true, article },
    {
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isHeaderAdmin = verifyFounderAdminHeader(req);

  if (!currentUser && !isHeaderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to edit articles." },
      { status: 401 }
    );
  }

  const { slug } = await context.params;
  const existing = await getArticleBySlug(slug, true);
  if (!existing) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  const isAuthor =
    Boolean(currentUser?.id) &&
    Boolean(existing.author_id) &&
    currentUser?.id === existing.author_id;

  if (!isHeaderAdmin && !isSessionAdmin && !isAuthor) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: Only the author or an admin can edit this article." },
      { status: 403 }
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

  const nextStatus =
    body.status === "draft" ||
    body.status === "pending_review" ||
    body.status === "published"
      ? (body.status as ArticleStatus)
      : existing.status;

  const updated = {
    ...existing,
    title:
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : existing.title,
    summary_short:
      typeof body.summary_short === "string" && body.summary_short.trim()
        ? body.summary_short.trim()
        : existing.summary_short,
    content_markdown:
      typeof body.content_markdown === "string" && body.content_markdown.trim()
        ? body.content_markdown.trim()
        : existing.content_markdown,
    cover_image_url:
      body.cover_image_url !== undefined
        ? typeof body.cover_image_url === "string" && body.cover_image_url.trim()
          ? body.cover_image_url.trim()
          : null
        : existing.cover_image_url,
    source_name:
      typeof body.source_name === "string" && body.source_name.trim()
        ? body.source_name.trim()
        : existing.source_name,
    source_url:
      body.source_url !== undefined
        ? typeof body.source_url === "string" && body.source_url.trim()
          ? body.source_url.trim()
          : null
        : existing.source_url,
    category:
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : existing.category,
    tags: Array.isArray(body.tags)
      ? body.tags.map((t) => String(t || "").trim()).filter(Boolean)
      : existing.tags,
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };

  const result = await upsertArticleRecord(updated);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "Update failed." },
      { status: 500 }
    );
  }

  try {
    revalidatePath("/");
    revalidatePath("/sangat");
    revalidatePath(`/articles/${result.article.slug}`);
    revalidatePath("/admin");
  } catch {
    // ignore
  }

  return NextResponse.json(
    { ok: true, article: result.article },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isHeaderAdmin = verifyFounderAdminHeader(req);

  if (!currentUser && !isHeaderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to delete articles." },
      { status: 401 }
    );
  }

  const { slug } = await context.params;
  const existing = await getArticleBySlug(slug, true);
  const isAuthor =
    Boolean(currentUser?.id) &&
    Boolean(existing?.author_id) &&
    currentUser?.id === existing?.author_id;

  if (!isHeaderAdmin && !isSessionAdmin && !isAuthor) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only the post author or an admin can delete this article.",
      },
      { status: 403 }
    );
  }

  const result = await deleteArticleBySlugOrId(slug);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "Could not delete article." },
      { status: 500 }
    );
  }

  if (existing?.cover_image_url) {
    await tryDeleteStorageImage(existing.cover_image_url);
  }

  try {
    revalidatePath("/");
    revalidatePath("/sangat");
    revalidatePath("/admin");
    if (existing?.slug) {
      revalidatePath(`/articles/${existing.slug}`);
    }
  } catch {
    // ignore
  }

  return NextResponse.json(
    { ok: true, deleted: slug },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
