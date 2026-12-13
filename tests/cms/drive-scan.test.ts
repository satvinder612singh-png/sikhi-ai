import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetState, signInAs, FOUNDER_EMAIL } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());

import { GET } from "@/app/api/library/drive-scan/route";
import { NextRequest } from "next/server";
import { buildDriveListUrl, driveFileToImportRow, extractDriveFolderId, parseDriveFiles } from "@/lib/drive-scan";

const get = (q: string) => GET(new NextRequest(`https://site.test/api/library/drive-scan${q}`));
const FOLDER = "1AbCdEfGhIjKlMnOpQr";

describe("drive-scan helpers", () => {
  it("extracts folder ids from links and ids, rejects junk", () => {
    expect(extractDriveFolderId(`https://drive.google.com/drive/folders/${FOLDER}?usp=sharing`)).toBe(FOLDER);
    expect(extractDriveFolderId(FOLDER)).toBe(FOLDER);
    expect(extractDriveFolderId("'; drop")).toBe("");
  });
  it("only ever lists, never writes", () => {
    const url = buildDriveListUrl({ folderId: FOLDER, apiKey: "k" });
    expect(url.startsWith("https://www.googleapis.com/drive/v3/files?")).toBe(true);
    expect(decodeURIComponent(url.replace(/\+/g, " "))).toContain("mimeType = 'application/pdf'");
    expect(decodeURIComponent(url.replace(/\+/g, " "))).toContain("trashed = false");
  });
  it("never invents author or summary", () => {
    const row = driveFileToImportRow({ id: FOLDER, name: "Some_Book Title.pdf" });
    expect(row.title_english).toBe("Some Book Title");
    expect(row.author).toBe("");
    expect(row.summary).toBe("");
    expect(row.licensing_status).toBe("unknown");
    expect(row.source_url).toBe(`https://drive.google.com/file/d/${FOLDER}/view`);
  });
  it("ignores malformed Drive entries", () => {
    const { files } = parseDriveFiles({ files: [{ id: "x", name: "bad" }, { id: FOLDER, name: "ok.pdf", size: "12" }, null] });
    expect(files).toEqual([{ id: FOLDER, name: "ok.pdf", size: 12, modifiedTime: undefined }]);
  });
});

describe("GET /api/library/drive-scan", () => {
  beforeEach(() => {
    resetState();
    process.env.GOOGLE_DRIVE_API_KEY = "test-key-not-real";
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.GOOGLE_DRIVE_API_KEY;
  });

  it("requires sign-in and a privileged role", async () => {
    expect((await get(`?folder=${FOLDER}`)).status).toBe(401);
    signInAs({ uid: "m1", email: "m@example.test" });
    expect((await get(`?folder=${FOLDER}`)).status).toBe(403);
  });

  it("returns import rows and never leaks the API key", async () => {
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ files: [{ id: FOLDER, name: "Book.pdf", size: "100" }] }), { status: 200 })
    );
    const res = await get(`?folder=${FOLDER}`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("test-key-not-real");
    const body = JSON.parse(text);
    expect(body.rows).toHaveLength(1);
    expect(spy.mock.calls[0][1]?.method ?? "GET").toBe("GET");
  });

  it("hides upstream error details (and the key) on failure", async () => {
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("key=test-key-not-real invalid", { status: 403 }));
    const res = await get(`?folder=${FOLDER}`);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("test-key-not-real");
  });

  it("reports missing configuration clearly", async () => {
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    delete process.env.GOOGLE_DRIVE_API_KEY;
    expect((await get(`?folder=${FOLDER}`)).status).toBe(503);
  });
});
