#!/usr/bin/env node
/**
 * One-off migration: record the uploader (`ownerUid` object metadata) on legacy
 * images under `site-media/` so their authors can keep managing them after the
 * Lane A ownership rules.
 *
 *  - DRY RUN by default. Pass --apply to write metadata.
 *  - NEVER deletes anything. Only sets object metadata `ownerUid`.
 *  - Only stamps an object when every article/post that references it has the
 *    same author. Conflicts and unreferenced objects are listed, not touched.
 *  - Objects that already have `ownerUid` are skipped.
 *
 * Usage (from a trusted machine, with your own Application Default Credentials;
 * never paste keys into chat or commit them):
 *   GOOGLE_CLOUD_PROJECT=<project> FIREBASE_STORAGE_BUCKET=<bucket> \
 *     node scripts/backfill-image-owners.cjs            # preview
 *   ... node scripts/backfill-image-owners.cjs --apply  # write
 */
const admin = require("firebase-admin");

const apply = process.argv.includes("--apply");
const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
if (!bucketName) throw new Error("Set FIREBASE_STORAGE_BUCKET.");

admin.initializeApp({ storageBucket: bucketName });
const db = admin.firestore();
const bucket = admin.storage().bucket();

function objectPathFromUrl(raw) {
  if (typeof raw !== "string") return null;
  let u;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  let enc = null;
  if (u.hostname === "firebasestorage.googleapis.com") {
    const m = u.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (m && m[1] === bucketName) enc = m[2];
  } else if (u.hostname === "storage.googleapis.com") {
    const m = u.pathname.match(/^\/([^/]+)\/(.+)$/);
    if (m && m[1] === bucketName) enc = m[2];
  }
  if (!enc) return null;
  let p;
  try { p = decodeURIComponent(enc); } catch { return null; }
  if (!p.startsWith("site-media/") || p.split("/").some((s) => !s || s === "." || s === "..")) return null;
  return p;
}

(async () => {
  /** objectPath -> Set<authorUid> */
  const refs = new Map();
  const add = (url, uid) => {
    const p = objectPathFromUrl(url);
    if (!p || !uid) return;
    if (!refs.has(p)) refs.set(p, new Set());
    refs.get(p).add(uid);
  };
  for (const [col, urlField] of [["articles", "cover_image_url"], ["posts", "image_url"]]) {
    const snap = await db.collection(col).select(urlField, "author_id").get();
    snap.forEach((d) => add(d.get(urlField), d.get("author_id")));
  }

  let stamped = 0, already = 0, conflict = 0, missing = 0;
  for (const [path, uids] of refs) {
    const file = bucket.file(path);
    const [exists] = await file.exists();
    if (!exists) { missing++; continue; }
    const [meta] = await file.getMetadata();
    if (meta.metadata && meta.metadata.ownerUid) { already++; continue; }
    if (uids.size !== 1) { conflict++; console.log("CONFLICT (not touched):", path); continue; }
    const [uid] = [...uids];
    console.log(`${apply ? "STAMP" : "would stamp"}: ${path}`);
    if (apply) await file.setMetadata({ metadata: { ownerUid: uid } });
    stamped++;
  }
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", referenced: refs.size, stamped, already, conflict, missing }));
})().catch((e) => { console.error(e.message); process.exit(1); });
