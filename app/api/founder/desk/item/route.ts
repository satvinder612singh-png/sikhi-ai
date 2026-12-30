import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { step } from "@/lib/khoji-one/store";
import type { Kind as KhojiKind } from "@/lib/khoji-one/types";
import { namesIn, tidy } from "@/lib/desk/search";
import { answer, createItem, forgetDraft, readContent, readItem, restore, saveDraft, saveItem, setItems } from "@/lib/desk/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One record with its words, its history and the names in it. With `sha`, one of its older texts. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => {
  const q = new URL(req.url).searchParams, id = q.get("id") ?? "", sha = q.get("sha"), r = await readItem(db, id);
  if (sha) { if (!r.versions.some((v) => v.sha === sha) && r.item.ask?.sha !== sha) throw new Refused("That version is not here.", 404); return reply({ ok: true, content: await readContent(db, sha) }); }
  return reply({ ok: true, ...r, names: await namesIn(r.content.text, r.item).catch(() => []) });
});

const AS: Partial<Record<string, KhojiKind>> = { chapter: "chapter", document: "chapter", paper: "chapter", person: "person", place: "place", event: "event", world: "world", sakhi: "sakhi", debate: "debate", source: "work" };
export const POST = (req: Request) => founderOnly(req, async ({ db }) => {
  const body = await readJson(req, 14_000_000), id = String(body.id ?? ""), again = async <T extends object>(x: T) => { await tidy(db, 2).catch(() => {}); return reply({ ok: true, ...x }); };
  switch (body.do) {
    case "new": return again(await createItem(db, body));
    case "save": return again({ item: await saveItem(db, id, Number(body.base), body) });
    case "draft": return reply({ ok: true, ...(await saveDraft(db, id, body)) });
    case "forget": await forgetDraft(db, id); return reply({ ok: true });
    case "restore": return again({ item: await restore(db, id, Number(body.n)) });
    case "answer": if (body.use !== "mine" && body.use !== "new") throw new Refused("Choose one of the two."); return again({ item: await answer(db, id, body.use) });
    /** Makes a page in Khoji from it. The page stays private there too, until the Founder opens it in Khoji. */
    case "khoji": {
      const { item, content } = await readItem(db, id), kind = AS[item.kind]; if (item.kh) throw new Refused("It already has a page in Khoji."); if (!kind) throw new Refused("This kind of record cannot have a page of its own. Put its words into a document first."); if (item.s === "archived") throw new Refused("Put it back from the archive first.");
      if (content.text.length > 200_000) throw new Refused("This text is too long for one page. Split it into two documents first."); if (content.text.includes("/api/founder/desk/file")) throw new Refused("It has private pictures, which visitors could not see. Take them out first, or use a picture from the website.");
      const facts = (content.facts ?? []).map(([a, b]) => `**${a}:** ${b}`).join("\n\n"), r = await step(true, { do: "add", node: { label: item.t.slice(0, 200), kind, ...(item.g !== "general" ? { g: [item.g] } : {}), ...(item.y ? { y0: item.y[0], y1: item.y[1] } : {}) }, text: [content.text, facts].filter(Boolean).join("\n\n"), ...(item.src ? { source: item.src } : {}) });
      if (r.id) await setItems(db, [id], { kh: r.id }); return reply({ ok: true, page: r.id });
    }
    default: throw new Refused("That is not a step.");
  }
});
