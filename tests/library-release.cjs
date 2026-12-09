const assert = require("node:assert/strict");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const projectId = "demo-learnsikhi-kirtan";
const url = "http://127.0.0.1:" + (process.env.LIBRARY_TEST_PORT || "23212");
const { createHash } = require("node:crypto");
const { reserveLibraryMedia, LIBRARY_IMAGE_CAP } = require("../lib/library-media-budget.ts");
const { createByteLimitedStream, isExcessiveContentLength } = require("../lib/proxy-security.ts");
const password = "Emulator-fixture-only-42";
const admin = initializeApp({ projectId });
const db = getFirestore(admin);

async function account(label, role, emailVerified = true) {
  const email = label + "@reader-test.example";
  const user = await getAuth(admin).createUser({ uid: label, email, password, emailVerified });
  await db.collection("profiles").doc(user.uid).set({ id: user.uid, role, email, display_name: label });
  const response = await fetch("http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST +
    "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-key", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  return { ...user, token: (await response.json()).idToken };
}

async function request(actor, method, route, body) {
  const headers = actor ? { Authorization: "Bearer " + actor.token } : {};
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(url + route, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
function expect(result, status) { assert.equal(result.status, status, JSON.stringify(result)); return result.data; }

async function run() {
  assert.equal(process.env.FIREBASE_PROJECT_ID, projectId);
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
  const a = await account("reader-a", "member");
  const b = await account("reader-b", "member");
  const scholar = await account("scholar", "scholar");
  const founder = await account("founder", "member");
  const unverifiedScholar = await account("unverified-scholar", "scholar", false);
  const moderator = await account("moderator", "sevadar");
  const unverifiedModerator = await account("unverified-moderator", "sevadar", false);
  const delegated = await account("delegated-reviewer-fixture", "sevadar");

  const sourceRoute = "/api/approved-sources";
  const source = { name: "Independent fixture", url: "https://scholar-fixture.example.org/reference" };
  expect(await request(null, "POST", sourceRoute, source), 401);
  for (const actor of [a, scholar, moderator, unverifiedModerator, delegated]) {
    expect(await request(actor, "POST", sourceRoute, source), 403);
    expect(await request(actor, "DELETE", sourceRoute + "?domain=scholar-fixture.example.org"), 403);
  }
  expect(await request(founder, "POST", sourceRoute, { ...source, url: "http://scholar-fixture.example.org" }), 400);
  expect(await request(founder, "POST", sourceRoute, { ...source, url: "https://127.0.0.1" }), 400);
  expect(await request(founder, "POST", sourceRoute, { ...source, url: "https://reader.sgpc.net." }), 400);
  expect(await request(founder, "POST", sourceRoute, { ...source, rss_url: "https://sgpc.org/feed" }), 400);
  const approved = expect(await request(founder, "POST", sourceRoute, source), 201).source;
  await db.collection("approved_sources").doc("institutional-fixture").set({
    id: "institutional-fixture", is_active: true, name: "Institutional fixture",
    domain: "scholar-fixture.example.net", url: "https://archive.sgpc.org", created_at: new Date().toISOString(),
  });
  const list = expect(await request(null, "GET", sourceRoute), 200).sources;
  assert.ok(list.some(entry => entry.id === approved.id));
  assert.ok(!list.some(entry => entry.name === "Institutional fixture"));
  await db.collection("profiles").doc(founder.uid).update({ is_banned: true });
  expect(await request(founder, "DELETE", sourceRoute + "?id=" + approved.id), 403);
  await db.collection("profiles").doc(founder.uid).update({ is_banned: false });
  expect(await request(founder, "DELETE", sourceRoute + "?id=" + approved.id), 200);
  assert.ok(!expect(await request(null, "GET", sourceRoute), 200).sources.some(entry => entry.id === approved.id));
  const prefs = { tradition: "comparative", custom_collections: [{ id: "fixture-nitnem", name: "A-only collection", bani_ids: [2, 90] }] };
  expect(await request(a, "PATCH", "/api/workspace", { nitnem_prefs: prefs }), 200);
  assert.equal(expect(await request(a, "GET", "/api/workspace"), 200).workspace.nitnem_prefs.custom_collections[0].name, "A-only collection");
  assert.ok(!expect(await request(b, "GET", "/api/workspace"), 200).workspace.nitnem_prefs?.custom_collections?.length);
  expect(await request(null, "GET", "/api/workspace"), 401);
  console.log("Founder-only scholarly source management, validation, institutional exclusion and Nitnem workspace privacy passed.");

  const route = "/api/library/import";
  const fixture = {
    title_english: "Review fixture manuscript", author: "Fixture author", summary: "A synthetic rights review work.",
    source_url: "https://example.org/fixture.pdf", licensing_status: "open_access",
    copyright_reviewed: true, transcription_permitted: true,
  };
  const body = { dry_run: true, publish_immediately: true, items: [fixture, fixture] };
  expect(await request(null, "POST", route, body), 401);
  expect(await request(a, "POST", route, body), 403);
  const dry = expect(await request(scholar, "POST", route, body), 200);
  assert.equal(dry.valid_count, 1);
  assert.equal(dry.duplicate_count, 1);
  assert.equal(dry.assessments[0].planned_status, "pending_review");
  assert.equal((await db.collection("puratan_library").get()).size, 0);
  const drafts = expect(await request(scholar, "POST", route, { items: [fixture], publish_immediately: true }), 201);
  assert.ok(drafts);
  const stored = (await db.collection("puratan_library").get()).docs[0];
  assert.equal(stored.data().status, "pending_review");
  const publicCatalogue = expect(await request(null, "GET", "/api/library", null), 200);
  assert.ok(!publicCatalogue.works.some(work => work.id === stored.id));
  const immediate = key => ({ publish_immediately: true, items: [{ ...fixture, title_english: key, source_url: "https://example.org/" + key + ".pdf" }] });
  const publish = await request(moderator, "POST", route, immediate("moderator-fixture"));
  expect(publish, 201);
  expect(await request(unverifiedScholar, "POST", route, body), 403);
  expect(await request(unverifiedModerator, "POST", route, immediate("unverified-moderator-fixture")), 403);
  assert.equal((await db.collection("puratan_library").where("title_english", "==", "moderator-fixture").get()).docs[0].data().status, "pending_review");
  assert.equal(stored.data().copyright_reviewed, false);
  assert.equal(stored.data().transcription_permitted, false);
  const item = "/api/library/" + stored.id;
  expect(await request(unverifiedModerator, "GET", "/api/library?status=pending_review"), 403);
  expect(await request(unverifiedModerator, "PATCH", item, { action: "approve" }), 403);
  expect(await request(scholar, "PATCH", item, { action: "approve" }), 403);
  expect(await request(moderator, "PATCH", item, { action: "restore" }), 409);
  expect(await request(moderator, "PATCH", item, { action: "approve" }), 200);
  const adminAction = { action: "publish_own_catalogue_entry", confirm_external_reference_only: true };
  expect(await request(founder, "POST", route, { items: [{ ...fixture, title_english: "Founder external fixture", source_url: "https://example.org/founder-external.pdf", licensing_status: "external_reference_only" }] }), 201);
  const founderDoc = (await db.collection("puratan_library").where("title_english", "==", "Founder external fixture").get()).docs[0];
  const founderItem = "/api/library/" + founderDoc.id;
  expect(await request(founder, "PATCH", founderItem, { action: "approve" }), 403);
  expect(await request(moderator, "PATCH", founderItem, adminAction), 403);
  expect(await request(founder, "PATCH", founderItem, { action: adminAction.action }), 400);
  expect(await request(founder, "PATCH", founderItem, adminAction), 200);
  const founderWork = expect(await request(null, "GET", founderItem), 200).work;
  assert.equal(founderWork.review_kind, "administrative_publication");
  assert.equal(founderWork.independently_reviewed, false);
  assert.equal(founderWork.copyright_reviewed, false);
  assert.equal(founderWork.transcription_permitted, false);
  assert.ok(founderWork.editions.every(edition => !edition.rights));
  expect(await request(founder, "PATCH", founderItem, adminAction), 409);
  const founderAudit = await db.collection("moderation_logs").where("action", "==", "library_publish_own_catalogue_entry").get();
  assert.equal(founderAudit.size, 1);
  const external = expect(await request(null, "GET", item), 200).work.editions[0];
  assert.equal(external.rights, undefined);
  const editionId = external.id;
  const rights = {
    action: "approve_edition_rights", edition_id: editionId, source_url: external.source_url,
    evidence_url: "https://example.org/edition-rights", evidence_note: "Synthetic edition-specific grant for integration tests only.",
    permissions: { read: true, render: true, transcribe: true }, expires_at: new Date(Date.now() + 3600_000).toISOString(),
    folio_url: "https://archive.org/download/release-fixture/folio.png",
  };
  expect(await request(moderator, "PATCH", item, rights), 403);
  await db.collection("profiles").doc(delegated.uid).update({ role: "member" });
  expect(await request(delegated, "PATCH", item, rights), 403);
  await db.collection("profiles").doc(delegated.uid).update({ role: "sevadar" });
  expect(await request(delegated, "PATCH", item, { ...rights, source_url: "https://example.org/other.pdf" }), 409);
  expect(await request(delegated, "PATCH", item, { ...rights, expires_at: "2000-01-01" }), 400);
  expect(await request(delegated, "PATCH", item, rights), 200);
  const granted = expect(await request(null, "GET", item), 200).work.editions[0].rights;
  assert.equal(granted.permissions.render, true);
  assert.equal(granted.permissions.embed, false);
  assert.equal(granted.permissions.modify, false);
  assert.equal(granted.permissions.export, false);
  const filter = "/api/library?transcriptionPermitted=true";
  assert.ok(expect(await request(null, "GET", filter), 200).works.some(work => work.id === stored.id));
  const hash = createHash("sha256").update(JSON.stringify([stored.id, editionId])).digest("hex");
  const client = "http://" + process.env.FIRESTORE_EMULATOR_HOST + "/v1/projects/" + projectId + "/databases/(default)/documents/";
  for (const path of ["library_edition_rights/" + hash, "library_media_budget/global"]) {
    const headers = { Authorization: "Bearer " + delegated.token };
    assert.equal((await fetch(client + path, { headers })).status, 403);
    assert.equal((await fetch(client + path, { method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: '{"fields":{}}' })).status, 403);
  }
  const folio = "/api/media-stream?work=" + stored.id + "&edition=" + editionId;
  assert.equal((await fetch(url + folio, { headers: { "X-Forwarded-For": "192.0.2.5" } })).status, 403);
  assert.equal((await fetch(url + folio + "&url=https://example.org/a.png", { headers: { Authorization: "Bearer " + a.token } })).status, 400);
  expect(await request(delegated, "PATCH", item, { action: "revoke_edition_rights", edition_id: editionId }), 200);
  assert.equal(expect(await request(null, "GET", item), 200).work.editions[0].rights, undefined);
  assert.ok(!expect(await request(null, "GET", filter), 200).works.some(work => work.id === stored.id));
  assert.equal((await fetch(url + folio, { headers: { Authorization: "Bearer " + a.token } })).status, 404);
  for (const action of ["library_approve_work", "approve_edition_rights", "revoke_edition_rights"]) {
    const audits = await db.collection("moderation_logs").where("action", "==", action).get();
    assert.equal(audits.size, 1, action);
  }

  assert.equal(isExcessiveContentLength(new Response(null, {
    headers: { "Content-Length": String(LIBRARY_IMAGE_CAP + 1) },
  }), LIBRARY_IMAGE_CAP), true);
  let cancelled = false;
  const upstream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(LIBRARY_IMAGE_CAP));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() { cancelled = true; },
  });
  const limited = createByteLimitedStream(upstream, LIBRARY_IMAGE_CAP).getReader();
  assert.equal((await limited.read()).value.byteLength, LIBRARY_IMAGE_CAP);
  await assert.rejects(() => limited.read(), /exceeded maximum/);
  assert.equal(cancelled, true);

  const secondAdmin = initializeApp({ projectId }, "second instance");
  try {
    const secondDb = getFirestore(secondAdmin);
    const windowStart = Math.floor(Date.now() / 86_400_000) * 86_400_000;
    for (let i = 0; i < 8; i++) {
      assert.equal(await reserveLibraryMedia(i % 2 ? secondDb : db, "shared-fixture-" + i, windowStart), true);
    }
    assert.equal(await reserveLibraryMedia(secondDb, "shared-fixture-next", windowStart), false);
    for (let i = 0; i < 4; i++) {
      assert.equal(await reserveLibraryMedia(i % 2 ? db : secondDb, "same-user", windowStart + 60_000), true);
    }
    assert.equal(await reserveLibraryMedia(secondDb, "same-user", windowStart + 120_000), false);
    for (let i = 0; i < 20; i++) {
      assert.equal(await reserveLibraryMedia(i % 2 ? db : secondDb, "day-fixture-" + i, windowStart + (i + 3) * 60_000), true);
    }
    assert.equal(await reserveLibraryMedia(db, "daily-overage", windowStart + 24 * 60_000), false);
    assert.equal((await db.collection("library_media_budget").doc("global").get()).data().day.bytes, 32 * LIBRARY_IMAGE_CAP);
  } finally {
    await deleteApp(secondAdmin);
  }
  console.log("Importer, verified editorial roles, explicit rights, revocation, audit records, direct Firestore denial, proxy authentication and shared quotas passed.");

  const bookmark = { id: "fixture-bookmark", kind: "library", title: "Reader fixture bookmark", href: "/granths/read/fixture", saved_at: new Date().toISOString() };
  const note = { id: "fixture-annotation", title: "Reader fixture annotation", text: "Account A only", body: "Account A only", is_private: true };
  expect(await request(a, "PATCH", "/api/workspace", { saved_items: [bookmark], personal_notes: [note] }), 200);
  const own = expect(await request(a, "GET", "/api/workspace"), 200).workspace;
  const other = expect(await request(b, "GET", "/api/workspace"), 200).workspace;
  assert.ok(own.saved_items.some(item => item.id === bookmark.id));
  assert.ok(own.personal_notes.some(item => item.id === note.id));
  assert.equal(other.saved_items.length, 0);
  assert.equal(other.personal_notes.length, 0);

  const created = expect(await request(a, "POST", "/api/research/collections", { title: "Reader fixture private research", visibility: "private" }), 201).collection;
  const query = "/api/research/collections?slug=" + created.slug;
  expect(await request(a, "GET", query), 200);
  expect(await request(b, "GET", query), 403);
  expect(await request(null, "GET", query), 403);
  console.log("Private Workspace bookmarks, annotations and Research collection ownership passed.");
}

run().catch(e => { console.error(e.stack); process.exitCode = 1; }).finally(() => deleteApp(admin));
