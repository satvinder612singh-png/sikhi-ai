import { founderOnly, Refused, reply } from "@/lib/founder/access";
import { fileType, MOST_FILE, readFile, safeName, takeFile } from "@/lib/desk/store";
import { isFounder } from "@/lib/khoji-one/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sends an original file to the Founder. Pictures may be shown in a page; everything else is only ever downloaded. */
export async function GET(req: Request) {
  const send = async () => {
    const q = new URL(req.url).searchParams, name = safeName(q.get("name") ?? "file"), type = fileType(name) ?? "application/octet-stream", data = await readFile(q.get("sha") ?? ""), picture = type.startsWith("image/");
    return new Response(new Uint8Array(data), { headers: { "content-type": picture || type === "application/pdf" ? type : "application/octet-stream", "content-disposition": `${picture ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex, nofollow", "content-security-policy": "default-src 'none'; sandbox" } });
  };
  // A picture inside a page is asked for by the browser itself, which can only show the sign-in cookie. It is checked on the server in the same way.
  if (!req.headers.get("authorization") && (await isFounder(req))) { try { return await send(); } catch (e) { if (e instanceof Refused) return reply({ ok: false, error: e.message }, e.status); throw e; } }
  return founderOnly(req, send);
}
export const POST = (req: Request) => founderOnly(req, async () => {
  if (Number(req.headers.get("content-length") ?? 0) > MOST_FILE) throw new Refused("Files can be up to 25 MB.", 413); let name = ""; try { name = decodeURIComponent(req.headers.get("x-file-name") ?? ""); } catch { /* refused below */ }
  if (!name) throw new Refused("The file has no name."); return reply({ ok: true, file: await takeFile(name, req.headers.get("x-file-sha") ?? "", Buffer.from(await req.arrayBuffer())) });
});
