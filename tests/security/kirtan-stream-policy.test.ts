import { describe, expect, it } from "vitest";
import {
  MAX_STREAM_BYTES,
  decideStream,
  driveIdFromRecordUrl,
  resolveAudioContentType,
  sanitizeRangeHeader,
} from "@/lib/kirtan-stream-policy";

const FOLDER = "folderIdAAAAAAAA";
const ID = "fileIdBBBBBBBBBB";
const none = new Set<string>();

describe("S5 — Drive audio proxy policy", () => {
  it("allows audio inside the configured Kirtan folder (guest playback preserved)", () => {
    const d = decideStream(
      { mimeType: "audio/mpeg", name: "a.mp3", size: "1000", parents: [FOLDER] },
      { allowedFolderId: FOLDER, registeredIds: none, fileId: ID }
    );
    expect(d).toEqual({ ok: true, contentType: "audio/mpeg" });
  });

  it("allows audio registered as a published Kirtan record even outside the folder", () => {
    const d = decideStream(
      { mimeType: "audio/mp4", name: "a.m4a", size: 10, parents: ["other"] },
      { allowedFolderId: FOLDER, registeredIds: new Set([ID]), fileId: ID }
    );
    expect(d.ok).toBe(true);
  });

  it("refuses audio that is neither in the folder nor registered", () => {
    const d = decideStream(
      { mimeType: "audio/mpeg", name: "a.mp3", size: 10, parents: ["other"] },
      { allowedFolderId: FOLDER, registeredIds: none, fileId: ID }
    );
    expect(d).toMatchObject({ ok: false, reason: "not-approved" });
  });

  it.each([
    ["application/pdf", "book.pdf"],
    ["text/html", "page.html"],
    ["application/vnd.google-apps.document", "Doc"],
    ["image/png", "scan.png"],
    ["application/octet-stream", "archive.zip"],
  ])("refuses non-audio file (%s)", (mimeType, name) => {
    const d = decideStream(
      { mimeType, name, size: 10, parents: [FOLDER] },
      { allowedFolderId: FOLDER, registeredIds: none, fileId: ID }
    );
    expect(d).toMatchObject({ ok: false, reason: "not-audio" });
  });

  it("allows generic binaries only when the extension is audio, and forces an audio Content-Type", () => {
    expect(resolveAudioContentType({ mimeType: "application/octet-stream", name: "x.mp3" })).toBe("audio/mpeg");
    expect(resolveAudioContentType({ mimeType: "text/html", name: "x.mp3" })).toBeNull();
  });

  it("refuses oversized files and unknown metadata", () => {
    expect(
      decideStream(
        { mimeType: "audio/mpeg", name: "a.mp3", size: MAX_STREAM_BYTES + 1, parents: [FOLDER] },
        { allowedFolderId: FOLDER, registeredIds: none, fileId: ID }
      )
    ).toMatchObject({ ok: false, status: 413 });
    expect(decideStream(null, { allowedFolderId: FOLDER, registeredIds: none, fileId: ID })).toMatchObject({
      ok: false,
      status: 404,
    });
  });

  it("with no folder configured nothing is implicitly approved", () => {
    const d = decideStream(
      { mimeType: "audio/mpeg", name: "a.mp3", size: 1, parents: [""] },
      { allowedFolderId: "", registeredIds: none, fileId: ID }
    );
    expect(d.ok).toBe(false);
  });

  it("extracts Drive ids from record urls (own proxy path and share links)", () => {
    expect(driveIdFromRecordUrl("/api/kirtan-stream/abcdefgh1234")).toBe("abcdefgh1234");
    expect(driveIdFromRecordUrl("https://drive.google.com/file/d/abcdefgh1234/view")).toBe("abcdefgh1234");
    expect(driveIdFromRecordUrl("https://evil.example/file/d/abcdefgh1234/view")).toBeNull();
  });

  it("only forwards simple byte ranges", () => {
    expect(sanitizeRangeHeader("bytes=0-1023")).toBe("bytes=0-1023");
    expect(sanitizeRangeHeader("bytes=500-")).toBe("bytes=500-");
    expect(sanitizeRangeHeader("bytes=0-1,5-9")).toBeNull();
    expect(sanitizeRangeHeader("items=0-5")).toBeNull();
    expect(sanitizeRangeHeader(null)).toBeNull();
  });
});
