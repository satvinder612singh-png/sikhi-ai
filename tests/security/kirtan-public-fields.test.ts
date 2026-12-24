/**
 * Anonymous visitors must receive only the public Kirtan fields. The fixture is
 * synthetic: every private value contains a recognisable marker so a leak at any
 * depth (including nested objects and fields added later) fails the test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";
import { PUBLIC_KIRTAN_TRACK_FIELDS } from "@/lib/kirtan-public";

const cacheWrites: unknown[] = [];
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => ({
  ...(await import("./helpers/mock-admin")).publicContentCacheFactory(),
  setEpochValidatedPublicCache: (_s: string, _k: string, value: unknown) => {
    cacheWrites.push(value);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import * as tracksRoute from "@/app/api/kirtan-tracks/route";

const MARK = "ZZPRIVATE";
const privateTrack = {
  title: "Synthetic Shabad One",
  gurmukhi_title: null,
  artist: "Synthetic Raagi Jatha",
  source_kind: "firebase_storage",
  audio_url: "https://storage.example.test/synthetic-one.mp3",
  mime_type: "audio/mpeg",
  file_size_bytes: 1234,
  duration_seconds: 300,
  playlist: null,
  status: "published",
  shabad_id: 101,
  shabad_title: "synthetic shabad",
  gurmukhi_text: null,
  ang: 42,
  prescribed_raag: "Synthetic Prescribed",
  performed_raag: "Synthetic Performed",
  writer: "Synthetic Writer",
  scripture_source: "Synthetic Source",
  is_multi_shabad: false,
  match_confidence: "high",
  // Everything below is private and must never reach a visitor.
  uploaded_by_name: `uploader.${MARK}@example.invalid`,
  uploaded_by_uid: `uid-${MARK}`,
  storage_path: `kirtan-audio/${MARK}-path.mp3`,
  file_name: `${MARK}-original-name.mp3`,
  fingerprint: `fingerprint-${MARK}`,
  content_sha256: `sha-${MARK}`,
  idempotency_key: `idem-${MARK}`,
  token_revoked_at: null,
  match_evidence: `evidence-${MARK}`,
  match_candidates: [{ title: `candidate-${MARK}`, reviewer: { email: `nested.${MARK}@example.invalid` } }],
  manually_confirmed: false,
  rights_confirmed: true,
  uploader: { email: `deep.${MARK}@example.invalid`, account: { id: `deep-id-${MARK}` } },
  future_internal_note: `note-${MARK}`,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-01T10:00:00.000Z",
};

const get = (q = "") => tracksRoute.GET(new NextRequest(`https://site.test/api/kirtan-tracks${q}`));

const prevKirtanPublic = process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;

beforeEach(() => {
  process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = "1";
  resetState();
  _resetRateLimitBucketsForTests();
  cacheWrites.length = 0;
  state.db.seed("kirtan_tracks/synthetic-1", privateTrack);
  state.db.seed("kirtan_tracks/synthetic-hidden", { ...privateTrack, title: "Hidden synthetic", status: "hidden" });
});

afterEach(() => {
  if (prevKirtanPublic === undefined) delete process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
  else process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = prevKirtanPublic;
});

describe("public Kirtan catalogue", () => {
  it("returns only the public fields, with no private value at any depth", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tracks).toHaveLength(1);
    expect(Object.keys(body.tracks[0]).sort()).toEqual([...PUBLIC_KIRTAN_TRACK_FIELDS].sort());
    expect(JSON.stringify(body)).not.toContain(MARK);
    expect(JSON.stringify(body)).not.toMatch(/@example\.invalid/);
  });

  it("still gives the player everything it needs to play and credit the recording", async () => {
    const [t] = (await (await get()).json()).tracks;
    expect(t).toMatchObject({
      id: "synthetic-1",
      title: "Synthetic Shabad One",
      artist: "Synthetic Raagi Jatha",
      audio_url: "https://storage.example.test/synthetic-one.mp3",
      source_kind: "firebase_storage",
      mime_type: "audio/mpeg",
      performed_raag: "Synthetic Performed",
      prescribed_raag: "Synthetic Prescribed",
      ang: 42,
      shabad_id: 101,
      status: "published",
    });
    // No internal matching or review field is public, including the confidence label.
    expect(Object.keys(t).filter((k) => /^match_|manually_confirmed|rights_confirmed|uploaded_by|storage_path|file_name/.test(k))).toEqual([]);
  });

  it("caches only the public projection", async () => {
    await get();
    expect(cacheWrites.length).toBeGreaterThan(0);
    expect(JSON.stringify(cacheWrites)).not.toContain(MARK);
  });

  it("keeps the full record for the Founder's Kirtan manager and refuses it to visitors", async () => {
    expect([401, 403]).toContain((await get("?scope=all")).status);
    signInAs({ uid: "founder-1", email: FOUNDER_EMAIL });
    const body = await (await get("?scope=all")).json();
    expect(body.ok).toBe(true);
    const full = body.tracks.find((t: { id: string }) => t.id === "synthetic-1");
    expect(full.uploaded_by_name).toBe(privateTrack.uploaded_by_name);
    expect(full.storage_path).toBe(privateTrack.storage_path);
  });
});
