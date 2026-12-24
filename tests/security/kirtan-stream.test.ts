import type { FakeFirestore } from "./helpers/fake-firestore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

const FOLDER = "kirtanFolderId01";
const KEY = "synthetic-drive-key";

type DriveMeta = { id: string; name: string; mimeType: string; size: string; parents: string[] };

/** Fake Drive: metadata endpoint + media endpoint. Records every upstream call. */
function installFakeDrive(files: Record<string, DriveMeta>, mediaContentType = "text/html") {
  const calls: Array<{ url: string; range: string | null }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const range = new Headers(init?.headers).get("range");
      calls.push({ url, range });
      const m = url.match(/drive\/v3\/files\/([^?]+)\?(.*)/);
      if (!m) return new Response("nope", { status: 404 });
      const file = files[decodeURIComponent(m[1])];
      if (!file) return new Response("{}", { status: 404 });
      if (m[2].includes("alt=media")) {
        // A hostile/misconfigured upstream may claim any content type.
        return new Response("AUDIOBYTES", { status: range ? 206 : 200, headers: { "content-type": mediaContentType, "content-length": "10" } });
      }
      return new Response(JSON.stringify(file), { status: 200, headers: { "content-type": "application/json" } });
    })
  );
  return calls;
}

/**
 * Fresh module registry per test (the route keeps small in-memory caches). The
 * helper is re-imported AFTER the reset so the test and the route share the same
 * fake Firestore instance.
 */
async function load() {
  vi.resetModules();
  // Use the (mocked) admin module the route itself receives, so seeding and the
  // route always share one fake Firestore.
  const admin = (await import("@/lib/firebase/admin")) as unknown as { getAdminDb: () => FakeFirestore };
  const db = admin.getAdminDb();
  db.docs.clear();
  const route = await import("@/app/api/kirtan-stream/[fileId]/route");
  return Object.assign(route, { db });
}

const call = (mod: Awaited<ReturnType<typeof load>>, id: string, headers: Record<string, string> = {}, method: "GET" | "HEAD" = "GET") => {
  const req = new Request(`https://site.test/api/kirtan-stream/${id}`, { method, headers }) as any;
  return (method === "GET" ? mod.GET : mod.HEAD)(req, { params: Promise.resolve({ fileId: id }) });
};

const prevKirtanPublic = process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;

beforeEach(() => {
  process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = "1";
  process.env.KIRTAN_DRIVE_API_KEY = KEY;
  process.env.KIRTAN_DRIVE_FOLDER_ID = FOLDER;
});
afterEach(() => {
  if (prevKirtanPublic === undefined) delete process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
  else process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = prevKirtanPublic;
  vi.unstubAllGlobals();
});

describe("S5 — Google Drive streaming restricted to approved audio", () => {
  it("guest can still stream audio from the Kirtan folder; Content-Type comes from verified metadata", async () => {
    installFakeDrive({ audioFile01: { id: "audioFile01", name: "a.mp3", mimeType: "audio/mpeg", size: "10", parents: [FOLDER] } });
    const res = await call(await load(), "audioFile01");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg"); // NOT the upstream's text/html
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toBe("AUDIOBYTES");
  });

  it("supports Range requests for seeking (HTTP 206) and forwards only a sanitized range", async () => {
    const calls = installFakeDrive({ audioFile01: { id: "audioFile01", name: "a.mp3", mimeType: "audio/mpeg", size: "10", parents: [FOLDER] } });
    const mod = await load();
    const ok = await call(mod, "audioFile01", { range: "bytes=2-5" });
    expect(ok.status).toBe(206);
    expect(calls.find((c) => c.url.includes("alt=media"))?.range).toBe("bytes=2-5");
    const evil = await call(mod, "audioFile01", { range: "bytes=0-1,5-9; x" });
    expect(evil.status).toBe(200);
    expect(calls.filter((c) => c.url.includes("alt=media")).pop()?.range).toBeNull();
  });

  it("HEAD works for players probing the stream", async () => {
    installFakeDrive({ audioFile01: { id: "audioFile01", name: "a.mp3", mimeType: "audio/mpeg", size: "10", parents: [FOLDER] } });
    const res = await call(await load(), "audioFile01", {}, "HEAD");
    expect(res.status).toBe(200);
  });

  it.each([
    ["a PDF in the same folder", { name: "Granth.pdf", mimeType: "application/pdf", parents: [FOLDER] }],
    ["an HTML document", { name: "x.html", mimeType: "text/html", parents: [FOLDER] }],
    ["a Google Doc", { name: "Notes", mimeType: "application/vnd.google-apps.document", parents: [FOLDER] }],
    ["an image", { name: "scan.png", mimeType: "image/png", parents: [FOLDER] }],
  ])("refuses %s", async (_l, partial) => {
    const calls = installFakeDrive({ fileXXXXXX1: { id: "fileXXXXXX1", size: "10", ...(partial as any) } });
    const res = await call(await load(), "fileXXXXXX1");
    expect(res.status).toBe(404);
    expect(calls.some((c) => c.url.includes("alt=media"))).toBe(false); // media never fetched
  });

  it("refuses audio from someone else's Drive folder that was never registered", async () => {
    const calls = installFakeDrive({ strangerAud1: { id: "strangerAud1", name: "x.mp3", mimeType: "audio/mpeg", size: "10", parents: ["someoneElsesFolder"] } });
    const res = await call(await load(), "strangerAud1");
    expect(res.status).toBe(404);
    expect(calls.some((c) => c.url.includes("alt=media"))).toBe(false);
  });

  it("allows audio outside the folder when a published Kirtan record references it", async () => {
    installFakeDrive({ registered01: { id: "registered01", name: "r.m4a", mimeType: "audio/mp4", size: "10", parents: ["elsewhere"] } });
    const mod = await load();
    mod.db.seed("kirtan_tracks/t1", { status: "published", source_kind: "google_drive", audio_url: "https://drive.google.com/file/d/registered01/view" });
    const res = await call(mod, "registered01");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mp4");
  });

  it("does not allow an UNPUBLISHED record's file", async () => {
    installFakeDrive({ hiddenfile01: { id: "hiddenfile01", name: "r.mp3", mimeType: "audio/mpeg", size: "10", parents: ["elsewhere"] } });
    const mod = await load();
    mod.db.seed("kirtan_tracks/t1", { status: "hidden", source_kind: "google_drive", audio_url: "https://drive.google.com/file/d/hiddenfile01/view" });
    expect((await call(mod, "hiddenfile01")).status).toBe(404);
  });

  it("refuses oversized files", async () => {
    installFakeDrive({ bigfile0001: { id: "bigfile0001", name: "b.mp3", mimeType: "audio/mpeg", size: String(400 * 1024 * 1024), parents: [FOLDER] } });
    expect((await call(await load(), "bigfile0001")).status).toBe(413);
  });

  it("rejects malformed ids before any Drive call", async () => {
    const calls = installFakeDrive({});
    const mod = await load();
    for (const id of ["short", "has space here!!", "../../etc/passwd", "a".repeat(200)]) {
      expect((await call(mod, id)).status).toBe(400);
    }
    expect(calls).toHaveLength(0);
  });

  it("rate-limits bulk scraping from one client", async () => {
    installFakeDrive({ audioFile01: { id: "audioFile01", name: "a.mp3", mimeType: "audio/mpeg", size: "10", parents: [FOLDER] } });
    const mod = await load();
    let last = 200;
    for (let i = 0; i < 125; i += 1) last = (await call(mod, "audioFile01", { "x-forwarded-for": "203.0.113.50" })).status;
    expect(last).toBe(429);
  });

  it("refusal responses are uniform and do not reveal file details", async () => {
    installFakeDrive({ fileXXXXXX1: { id: "fileXXXXXX1", name: "Secret.pdf", mimeType: "application/pdf", size: "10", parents: [FOLDER] } });
    const res = await call(await load(), "fileXXXXXX1");
    expect(await res.text()).toBe("Audio not available");
  });
});
