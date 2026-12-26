import { asFounder } from "@/lib/khoji-founder-request";
import { cancelImport, commitImport, stageImport } from "@/lib/knowledge/import/staging";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Step one: read the files and report what they would change. Nothing is added yet. */
export async function POST(req: Request) {
  return asFounder(req, async () => {
    const files = (await req.formData()).getAll("files").filter((f): f is File => f instanceof File);
    return { preview: stageImport(await Promise.all(files.map(async (f) => ({ name: f.name, data: Buffer.from(await f.arrayBuffer()) })))) };
  });
}

/** Step two: the founder confirms. */
export async function PUT(req: Request) {
  return asFounder(req, async () => {
    const body = (await req.json()) as { stagingId?: string; confirm?: boolean };
    if (body.confirm !== true || !body.stagingId) throw new Error("Confirm the import first.");
    return { result: commitImport(body.stagingId) };
  });
}

export async function DELETE(req: Request) {
  return asFounder(req, async () => {
    cancelImport(String(((await req.json()) as { stagingId?: string }).stagingId ?? ""));
    return {};
  });
}
