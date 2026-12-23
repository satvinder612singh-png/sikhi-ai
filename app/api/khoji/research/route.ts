import { NextRequest } from "next/server";
import { asFounder, reply } from "@/lib/khoji/founder-access";
import { checkResearchPackage, ITEM_TYPES, type KhojiItemType } from "@/lib/khoji/research-package";
import { changeStatus, EDITABLE, editRecord, importResearch, readResearch } from "@/lib/khoji/store";
import { EVIDENCE_META } from "@/lib/khoji/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_BYTES = 8 * 1024 * 1024;

/** The full collection, including drafts and held records. */
export async function GET(req: NextRequest) {
  return asFounder(req, async (db) => reply({ ok: true, research: await readResearch(db) }));
}

/** Adds a research package. Nothing in it can arrive approved or published. */
export async function POST(req: NextRequest) {
  return asFounder(req, async (db, uid) => {
    if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return reply({ ok: false, error: "The file is too large." }, 413);
    const text = await req.text();
    if (text.length > MAX_BYTES) return reply({ ok: false, error: "The file is too large." }, 413);
    let input: unknown;
    try { input = JSON.parse(text); } catch { return reply({ ok: false, error: "The file is not a research package." }, 400); }
    const checked = checkResearchPackage(input);
    if (!checked.ok) return reply({ ok: false, error: "The package did not pass its checks. Nothing was added.", details: checked.errors }, 400);
    return reply({ ok: true, counts: checked.counts, result: await importResearch(db, checked.items, uid) });
  });
}

/** Changes a status, or a record's wording. */
export async function PATCH(req: NextRequest) {
  return asFounder(req, async (db, uid) => {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (body?.action === "status") {
      const { type, ids, status } = body;
      if (!ITEM_TYPES.includes(type as KhojiItemType) || typeof status !== "string" || !Array.isArray(ids) || !ids.length || ids.length > 400 || ids.some((x) => typeof x !== "string"))
        return reply({ ok: false, error: "Choose the entries and a status." }, 400);
      return reply({ ok: true, ...(await changeStatus(db, type as KhojiItemType, ids as string[], status, uid)) });
    }
    if (body?.action === "edit" && typeof body.id === "string" && body.fields && typeof body.fields === "object") {
      const fields: Partial<Record<(typeof EDITABLE)[number], string>> = {};
      for (const key of EDITABLE) {
        const value = (body.fields as Record<string, unknown>)[key];
        if (value === undefined) continue;
        if (typeof value !== "string" || value.length > 6000 || ((key === "title" || key === "summary") && !value.trim()) || (key === "evidence" && !(value in EVIDENCE_META)))
          return reply({ ok: false, error: "Check the wording and try again." }, 400);
        fields[key] = value.trim();
      }
      if (!Object.keys(fields).length) return reply({ ok: false, error: "Nothing was changed." }, 400);
      return (await editRecord(db, body.id, fields, uid)) ? reply({ ok: true }) : reply({ ok: false, error: "That record was not found." }, 404);
    }
    return reply({ ok: false, error: "Unknown action." }, 400);
  });
}
