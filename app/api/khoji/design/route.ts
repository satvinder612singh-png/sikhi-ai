import { asFounder } from "@/lib/khoji-founder-request";
import { readDesignState, writeDesignState } from "@/lib/khoji-design/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return asFounder(req, () => ({ design: readDesignState() }));
}

export async function PUT(req: Request) {
  return asFounder(req, async () => ({ design: writeDesignState(await req.json()) }));
}
