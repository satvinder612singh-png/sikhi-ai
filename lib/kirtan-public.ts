/**
 * The only Kirtan track fields anyone may receive without signing in.
 *
 * Built field by field (an allowlist), never by copying the stored record and
 * deleting things, so a field added to the database later stays private until
 * someone deliberately adds it here. Uploader identity (email, account ID),
 * storage paths, original file names, file fingerprints, upload keys and every
 * internal matching field (match_confidence, match_evidence, match_candidates,
 * manually_confirmed) are deliberately absent: the public player does not read
 * them. Public credit is the
 * performer (`artist`), which is what the player shows.
 */
import type { KirtanCatalogTrackRecord } from "@/app/api/kirtan-tracks/route";

export const PUBLIC_KIRTAN_TRACK_FIELDS = [
  "id",
  "title",
  "gurmukhi_title",
  "artist",
  "source_kind",
  "audio_url",
  "mime_type",
  "file_size_bytes",
  "duration_seconds",
  "playlist",
  "status",
  "shabad_id",
  "shabad_title",
  "gurmukhi_text",
  "ang",
  "prescribed_raag",
  "performed_raag",
  "writer",
  "scripture_source",
  "is_multi_shabad",
] as const;

export type PublicKirtanTrack = Pick<KirtanCatalogTrackRecord, (typeof PUBLIC_KIRTAN_TRACK_FIELDS)[number]>;

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function toPublicKirtanTrack(t: KirtanCatalogTrackRecord): PublicKirtanTrack {
  return {
    id: String(t.id),
    title: String(t.title),
    gurmukhi_title: str(t.gurmukhi_title),
    artist: String(t.artist),
    source_kind: t.source_kind,
    audio_url: String(t.audio_url || ""),
    mime_type: str(t.mime_type),
    file_size_bytes: num(t.file_size_bytes),
    duration_seconds: num(t.duration_seconds),
    playlist: str(t.playlist),
    status: t.status,
    shabad_id: num(t.shabad_id),
    shabad_title: str(t.shabad_title),
    gurmukhi_text: str(t.gurmukhi_text),
    ang: num(t.ang),
    prescribed_raag: str(t.prescribed_raag),
    performed_raag: str(t.performed_raag),
    writer: str(t.writer),
    scripture_source: str(t.scripture_source),
    is_multi_shabad: Boolean(t.is_multi_shabad),
  };
}
