import type { ArticleRecord } from "@/lib/articles-store";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";

export const ROOT = "/sikhstacks";
export const savedPath = ROOT + "?view=saved";
export const discussionPath = ROOT + "?view=discussions";
export const papersPath = ROOT + "/papers";
export const paperPath = (slug: string, version?: number) => papersPath + "/" + encodeURIComponent(slug) + (version ? "?version=" + version : "");
export const authorPath = (id: string) => ROOT + "?author=" + encodeURIComponent(id);
export const readPath = (slug: string) => ROOT + "/" + encodeURIComponent(slug);
export const loginPath = (slug: string) =>
  "/login?next=" + encodeURIComponent(readPath(slug) + "#discussion");

export function bookmark(a: ArticleRecord) {
  return {
    id: "story-" + a.id, storyId: a.id, kind: "article" as const,
    title: a.title, subtitle: [a.author_name, a.source_name].filter(Boolean).join(" · "),
    href: "/articles/" + encodeURIComponent(a.slug),
  };
}

export function articleSaves(items: SavedWorkspaceItem[]) {
  return items.filter(item => item.kind === "article" && item.id.startsWith("story-"));
}

function validSegment(value: unknown): value is string {
  return typeof value === "string" && !!value.trim() && !/[\\/]/.test(value) &&
    value !== "." && value !== "..";
}

function published(a: ArticleRecord | undefined): a is ArticleRecord {
  return a?.status === "published" && validSegment(a.id) && validSegment(a.slug)
    && typeof a.title === "string" && !!a.title.trim() && typeof a.content_markdown === "string";
}

// Even for a moderator, these views must describe only what a visitor can read.
async function read<T>(path: string, signal: AbortSignal): Promise<T | null> {
  const response = await fetch(path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: "no-store", credentials: "omit",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Request failed");
  const body = await response.json();
  if (body?.ok !== true || body.warning) throw new Error("Invalid response");
  return body as T;
}

export async function story(slug: string, signal: AbortSignal) {
  if (!validSegment(slug)) return null;
  const data = await read<{ article: ArticleRecord }>("/api/articles/" + encodeURIComponent(slug), signal);
  if (data && !data.article) throw new Error("Missing article");
  return published(data?.article) && data.article.slug === slug ? data.article : null;
}

export type Writer = { id: string; display_name: string; bio?: string };

export async function writer(id: string, signal: AbortSignal) {
  if (!validSegment(id)) return null;
  const result = await read<{ profile: Writer & { directory_listed?: boolean }; isDefaultShell?: boolean }>(
    "/api/profiles?id=" + encodeURIComponent(id), signal
  );
  const profile = result?.profile;
  if (result?.isDefaultShell || !profile?.directory_listed || profile.id !== id) return null;
  return { id, display_name: profile.display_name, bio: profile.bio };
}

export type Page = {
  articles: ArticleRecord[];
  next: string | null;
  unavailable: number;
  comments?: Map<string, number>;
};

function topicKey(label: string) {
  return label.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
}

// Build both columns from the same published set. Preserve the author's spelling
// for display, but match duplicate tags, category names and URLs consistently.
export function discover(articles: ArticleRecord[], selected: string) {
  const topics = new Map<string, string>();
  const authors = new Map<string, string>();
  const key = topicKey(selected);
  const matches = articles.filter(article => {
    if (!published(article)) return false;
    const labels = [article.category, ...(article.tags ?? [])];
    let include = !key;
    for (const label of labels) {
      if (typeof label !== "string") continue;
      const id = topicKey(label);
      if (!id) continue;
      if (!topics.has(id)) topics.set(id, label.trim());
      if (id === key) include = true;
    }
    if (include && article.author_id && article.author_name && !authors.has(article.author_id)) {
      authors.set(article.author_id, article.author_name);
    }
    return include;
  });
  return { topics, authors, matches, key };
}

// The existing comment index covers only the newest 100 articles and gallery
// posts. Intersect it with the public article API and discard unrelated IDs.
export async function conversations(signal: AbortSignal): Promise<Page> {
  const [page, activity] = await Promise.all([
    latest("", "", signal, 100),
    read<{ counts: Record<string, number> }>("/api/post-comments?counts=true", signal),
  ]);
  const counts = activity?.counts;
  if (!counts || typeof counts !== "object" || Array.isArray(counts)) {
    throw new Error("Missing comment counts");
  }
  const comments = new Map<string, number>();
  const articles = page.articles.filter(a => {
    const n = counts[a.id];
    if (!Number.isSafeInteger(n) || n < 1) return false;
    comments.set(a.id, n);
    return true;
  });
  return { articles, comments, next: null, unavailable: 0 };
}

export async function latest(author: string, cursor: string, signal: AbortSignal, limit = 15): Promise<Page> {
  const params = new URLSearchParams({ status: "published", limit: String(limit) });
  if (author) params.set("authorId", author);
  if (cursor) params.set("cursor", cursor);
  const data = await read<{ articles: ArticleRecord[]; nextCursor: string | null }>(
    "/api/articles?" + params, signal
  );
  if (!Array.isArray(data?.articles)) throw new Error("Missing list");
  return {
    articles: data.articles.filter(a => published(a) && (!author || a.author_id === author)),
    next: data.nextCursor && data.nextCursor !== cursor ? data.nextCursor : null,
    unavailable: 0,
  };
}

// Resolve saved slugs in small pages, independently of the age of the post.
// A renamed or republished slug must never substitute another writer's work.
export async function savedPage(items: SavedWorkspaceItem[], cursor: string, signal: AbortSignal): Promise<Page> {
  const offset = Number(cursor);
  const batch = items.slice(offset, offset + 8);
  const results = await Promise.all(batch.map(async item => {
    const match = /^\/articles\/([^/?#]+)$/.exec(item.href);
    if (!match) return null;
    let slug: string;
    try { slug = decodeURIComponent(match[1]); } catch { return null; }
    const a = await story(slug, signal);
    return a && bookmark(a).id === item.id ? a : null;
  }));
  const articles = results.filter((a): a is ArticleRecord => !!a);
  return {
    articles, unavailable: batch.length - articles.length,
    next: offset + batch.length < items.length ? String(offset + batch.length) : null,
  };
}
