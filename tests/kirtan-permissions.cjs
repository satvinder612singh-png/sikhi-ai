/*
 * Run against local Firebase Auth, Firestore, Storage and the locally built app.
 * The app must use this same demo project, the emulator hosts below, and
 * FOUNDER_ADMIN_EMAIL=student1313@learnsikhi.com. Nothing contacts production.
 */
const assert = require("node:assert/strict");
const { generateKeyPairSync } = require("node:crypto");
const { cert, initializeApp: initializeAdmin, deleteApp: deleteAdmin } = require("firebase-admin/app");
const { getAuth: getAdminAuth } = require("firebase-admin/auth");
const { getFirestore: getAdminDb } = require("firebase-admin/firestore");
const { initializeApp, deleteApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = require("firebase/auth");
const {
  getFirestore, connectFirestoreEmulator, doc, getDocFromServer,
  setDoc, updateDoc, deleteDoc, terminate,
} = require("firebase/firestore");
const { getStorage, connectStorageEmulator, ref, uploadBytes, getMetadata, deleteObject } = require("firebase/storage");

const projectId = "demo-learnsikhi-kirtan";
const storageBucket = `${projectId}.appspot.com`;
const base = "http://127.0.0.1:3195";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";

const stamp = Date.now();
const password = "local-qa-only-42";
const clients = [];
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const admin = initializeAdmin({
  projectId,
  credential: cert({ projectId, clientEmail: `qa@${projectId}.iam.gserviceaccount.com`, privateKey }),
});
const db = getAdminDb(admin);
const adminAuth = getAdminAuth(admin);

async function makeAccount(role, verified = true, founder = false) {
  const email = founder ? "student1313@learnsikhi.com" : `${role}-${verified ? "verified" : "unverified"}-${stamp}@example.test`;
  if (founder) {
    const old = await adminAuth.getUserByEmail(email).catch(() => null);
    if (old) await adminAuth.deleteUser(old.uid);
  }
  const record = await adminAuth.createUser({ email, emailVerified: verified, password });
  await db.collection("profiles").doc(record.uid).set({ id: record.uid, email, role, display_name: role, bio: "" });
  const app = initializeApp({ projectId, storageBucket, apiKey: "emulator-key", appId: "emulator-app" }, record.uid);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const clientDb = getFirestore(app);
  connectFirestoreEmulator(clientDb, "127.0.0.1", 8080);
  const storage = getStorage(app);
  connectStorageEmulator(storage, "127.0.0.1", 9199);
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  clients.push({ app, clientDb });
  return { uid: user.uid, token: await user.getIdToken(), storage, db: clientDb };
}

function wave(seed) {
  const audio = Buffer.alloc(108);
  audio.write("RIFF", 0);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(8000, 24);
  audio.writeUInt32LE(16000, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  audio.writeUInt16LE(seed, 44);
  return audio;
}

function forbiddenStorageUpload(actor, name, bytes, ownerUid = actor.uid) {
  const path = `kirtan-staging/${ownerUid}/${stamp}-${name}.wav`;
  return {
    path,
    object: ref(actor.storage, path),
    upload: (metadata = { ownerUid: actor.uid, uploadId: name }) =>
      uploadBytes(ref(actor.storage, path), bytes, { contentType: "audio/wav", customMetadata: metadata }),
  };
}

async function call(actor, method, path, payload, expected) {
  const headers = actor ? { Authorization: `Bearer ${actor.token}` } : {};
  if (payload && !(payload instanceof FormData) && !Buffer.isBuffer(payload)) headers["Content-Type"] = "application/json";
  const response = await fetch(base + path, {
    method, headers,
    body: payload instanceof FormData || Buffer.isBuffer(payload) ? payload : payload ? JSON.stringify(payload) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}

const endpoint = "/api/kirtan-tracks";
const stagingEndpoint = endpoint + "/staging";

async function stage(actor, bytes) {
  const upload = await call(actor, "POST", stagingEndpoint, { file_name: "fixture.wav", size: bytes.length }, 201);
  const target = `${stagingEndpoint}?id=${upload.id}`;
  for (let offset = 0, index = 0; offset < bytes.length; offset += upload.chunkBytes, index++) {
    await call(actor, "PUT", `${target}&chunk=${index}`, bytes.subarray(offset, offset + upload.chunkBytes), 200);
  }
  return (await call(actor, "PATCH", target, null, 200)).staging_path;
}
const privateScope = endpoint + "?scope=all";
const deny = (promise) => assert.rejects(promise, { code: "permission-denied" });
const denyStorage = (promise) => assert.rejects(promise, { code: "storage/unauthorized" });

async function verify() {
  const founder = await makeAccount("founder", true, true);
  const editor = await makeAccount("page_editor");
  const member = await makeAccount("member");
  const sevadar = await makeAccount("sevadar");
  const unverified = await makeAccount("page_editor", false);
  const forgedFounder = await makeAccount("founder");
  const title = `QA Recording ${stamp}`;

  const workspace = "/api/workspace";
  await call(null, "GET", workspace, null, 401);
  const topic = (scope, action, topics) => ({ topic_operation: { scope, action, topics } });
  await call(editor, "PATCH", workspace, topic("pathways", "add", ["mool_mantar"]), 200);
  await call(editor, "PATCH", workspace, topic("academy", "add", ["gurmukhi:practice-1"]), 200);
  await call(editor, "PATCH", workspace, topic("academy", "add", ["mool_mantar"]), 400);
  await call(member, "PATCH", workspace, topic("academy", "add", ["gurmukhi:practice-2"]), 200);
  await call(editor, "PATCH", workspace, topic("academy", "reset", []), 200);
  assert.deepEqual((await call(editor, "GET", workspace, null, 200)).workspace.learning_progress.completed_topics, ["mool_mantar"]);
  assert.deepEqual((await call(member, "GET", workspace, null, 200)).workspace.learning_progress.completed_topics, ["gurmukhi:practice-2"]);
  await deny(getDocFromServer(doc(member.db, "user_workspaces", editor.uid)));

  await call(null, "GET", "/api/cms?mode=editor", null, 401);
  await call(member, "GET", "/api/cms?mode=editor", null, 403);
  await call(member, "POST", "/api/cms", {}, 403);
  await call(editor, "GET", "/api/cms?mode=editor", null, 200);
  const publicCms = await call(null, "GET", "/api/cms", null, 200);
  assert.ok(publicCms.published);
  assert.equal(Object.hasOwn(publicCms, "draft"), false);

  const slug = `private-research-${stamp}`;
  const privateResearch = "/api/research/collections?slug=" + slug;
  await db.collection("research_collections").doc(slug).set({ slug, owner_uid: editor.uid, visibility: "private", title: "Private test collection" });
  await call(editor, "GET", privateResearch, null, 200);
  await call(member, "GET", privateResearch, null, 403);
  await call(null, "GET", privateResearch, null, 403);
  await deny(getDocFromServer(doc(member.db, "research_collections", slug)));

  for (const actor of [member, unverified, forgedFounder]) {
    await call(actor, "GET", privateScope, null, 403);
    await call(actor, "POST", endpoint + "/classify", { title }, 403);
    await call(actor, "POST", endpoint + "/staging", null, 403);
    await call(actor, "POST", endpoint, { staging_path: "not-owned", rights_confirmed: true }, 403);
    await call(actor, "POST", "/api/kirtan-upload", null, 403);
    await call(actor, "PATCH", endpoint, { action: "update", id: "unknown", title }, 403);
    await call(actor, "DELETE", endpoint, { id: "unknown", confirmed: true }, 403);
    await denyStorage(forbiddenStorageUpload(actor, "forbidden", wave(2)).upload());
  }
  await call(null, "GET", privateScope, null, 401);
  await call(null, "GET", endpoint, null, 200);
  for (const actor of [editor, sevadar, founder]) {
    assert.equal((await call(actor, "GET", "/api/admin/overview", null, 200)).permissions.canManageKirtan, true);
    await call(actor, "GET", privateScope, null, 200);
    await call(actor, "POST", stagingEndpoint, { file_name: "oversize.wav", size: 80 * 1024 * 1024 + 1 }, 400);
    await call(actor, "POST", stagingEndpoint, { file_name: "fixture.wav", size: 108 }, 201);
    await call(actor, "POST", endpoint, { title }, 400);
  }
  await denyStorage(forbiddenStorageUpload(editor, "cross-owner", wave(3), member.uid).upload());
  const tokenAttempt = forbiddenStorageUpload(editor, "download-token", wave(3));
  await denyStorage(tokenAttempt.upload({ ownerUid: editor.uid, firebaseStorageDownloadTokens: "test-token" }));
  const source = await stage(editor, wave(1));
  await denyStorage(getMetadata(ref(editor.storage, source)));
  const stagedUrl = `http://127.0.0.1:9199/v0/b/${storageBucket}/o/${encodeURIComponent(source)}?alt=media`;
  assert.equal((await fetch(stagedUrl)).ok, false);
  await denyStorage(uploadBytes(ref(editor.storage, source), wave(2), { contentType: "audio/wav" }));
  const published = (await call(editor, "POST", endpoint, {
    title, artist: "Test Raagi", file_name: "test.wav", staging_path: source,
    rights_confirmed: true, idempotency_key: `fixture-${stamp}`,
  }, 201)).track;
  assert.equal(published.status, "published");
  assert.ok(published.match_confidence);
  assert.ok((await fetch(published.audio_url)).ok, "published sound URL is publicly readable");
  assert.equal((await call(member, "GET", endpoint, null, 200)).tracks.some((track) => track.id === published.id), true);
  for (const actor of [member, editor, sevadar, founder]) {
    const track = doc(actor.db, "kirtan_tracks", published.id);
    await deny(getDocFromServer(track));
    await deny(updateDoc(track, { title: "Unaudited write" }));
    await deny(deleteDoc(track));
    for (const prefix of ["kirtan-audio", "kirtan-hidden"]) {
      const object = ref(actor.storage, `${prefix}/${stamp}-forbidden.wav`);
      await denyStorage(uploadBytes(object, wave(4), { contentType: "audio/wav" }));
    }
    await denyStorage(deleteObject(ref(actor.storage, published.storage_path)));
  }
  await deny(setDoc(doc(editor.db, "kirtan_upload_sessions", editor.uid), { expires_at: new Date(), email: "editor@example.test" }));
  await call(editor, "DELETE", endpoint + "?cleanup=staging", null, 403);
  await call(editor, "DELETE", endpoint, { id: published.id, confirmed: true }, 403);
  await call(sevadar, "DELETE", endpoint, { id: published.id, confirmed: true }, 403);
  await call(founder, "DELETE", endpoint, { id: published.id, confirmed: true }, 409);
  await call(editor, "PATCH", endpoint, { id: published.id, action: "update", title: title + " Edited" }, 200);
  await call(sevadar, "PATCH", endpoint, { id: published.id, action: "update", playlist: "Verified Seva" }, 200);
  await call(member, "PATCH", endpoint, { id: published.id, action: "hide", confirmed: true }, 403);
  await call(editor, "PATCH", endpoint, { id: published.id, action: "hide" }, 400);
  await call(editor, "PATCH", endpoint, { id: published.id, action: "replace_audio", confirmed: true }, 400);
  await call(editor, "PATCH", endpoint, { id: published.id, action: "replace_audio", rights_confirmed: true }, 400);
  await call(editor, "PATCH", endpoint, { id: published.id, action: "confirm_candidate", candidate: { shabadId: -1 } }, 400);

  // Seed a candidate to test the confirmation contract independently of external BaniDB availability.
  await db.collection("kirtan_tracks").doc(published.id).update({
    match_candidates: [{ shabadId: 77, title: "Fixture BaniDB candidate", ang: 12, prescribedRaag: "Sri Raag" }],
  });
  const confirmed = (await call(editor, "PATCH", endpoint, {
    id: published.id, action: "confirm_candidate", candidate: { shabadId: 77, ang: 999 },
  }, 200)).track;
  assert.equal(confirmed.ang, 12);
  assert.equal(confirmed.match_confidence, "confirmed");

  const duplicate = await stage(sevadar, wave(1));
  await call(sevadar, "POST", endpoint, { title, rights_confirmed: true, staging_path: duplicate }, 409);
  const invalid = await stage(editor, Buffer.alloc(64));
  await call(editor, "PATCH", endpoint, { id: published.id, action: "replace_audio", confirmed: true, rights_confirmed: true, staging_path: invalid }, 400);
  const newSource = await stage(editor, wave(5));
  const changed = (await call(editor, "PATCH", endpoint, {
    id: published.id, action: "replace_audio", confirmed: true, rights_confirmed: true,
    staging_path: newSource, file_name: "replacement.wav",
  }, 200)).track;
  assert.equal(changed.id, published.id);
  assert.notEqual(changed.storage_path, published.storage_path);
  assert.ok((await fetch(changed.audio_url)).ok);
  assert.equal((await fetch(published.audio_url)).ok, false);

  const publicSearch = await call(null, "GET", "/api/search", null, 200);
  const searchId = `pub-kirtan-${published.id}`;
  assert.equal(publicSearch.items.some(item => item.id === searchId), true);
  const searchResponse = await fetch(base + "/api/search");
  assert.match(searchResponse.headers.get("cache-control"), /no-store/);
  assert.equal((await searchResponse.json()).items.some(item => item.id === searchId), true);
  const hidden = (await call(editor, "PATCH", endpoint, { id: published.id, action: "hide", confirmed: true }, 200)).track;
  const hiddenSearch = await call(null, "GET", "/api/search", null, 200);
  assert.equal(hiddenSearch.items.some(item => item.id === searchId), false);
  assert.equal(hidden.status, "hidden");
  assert.equal((await fetch(changed.audio_url)).ok, false);
  assert.equal((await call(null, "GET", endpoint, null, 200)).tracks.some((track) => track.id === published.id), false);
  await denyStorage(getMetadata(ref(editor.storage, hidden.storage_path)));
  const multipleChunks = Buffer.concat([wave(6), Buffer.alloc(8 * 1024 * 1024)]);
  const third = await stage(editor, multipleChunks);
  const hiddenReplacement = (await call(editor, "PATCH", endpoint, {
    id: published.id, action: "replace_audio", confirmed: true, rights_confirmed: true,
    staging_path: third, file_name: "hidden-replacement.wav",
  }, 200)).track;
  assert.equal(hiddenReplacement.status, "hidden");
  assert.equal(hiddenReplacement.audio_url, "");
  assert.equal(hiddenReplacement.file_size_bytes, multipleChunks.length);
  const restored = (await call(editor, "PATCH", endpoint, { id: published.id, action: "restore" }, 200)).track;
  assert.equal(restored.status, "published");
  assert.ok((await fetch(restored.audio_url)).ok);

  await updateDoc(doc(founder.db, "profiles", member.uid), { role: "page_editor" });
  await call(member, "GET", privateScope, null, 200);
  const formerlyMember = await stage(member, wave(7));
  const inFlight = await call(member, "POST", stagingEndpoint, { file_name: "in-flight.wav", size: wave(8).length }, 201);
  await call(editor, "PUT", `${stagingEndpoint}?id=${inFlight.id}&chunk=0`, wave(8), 404);
  await updateDoc(doc(founder.db, "profiles", member.uid), { role: "member" });
  await call(member, "GET", privateScope, null, 403);
  await call(member, "POST", stagingEndpoint, { file_name: "revoked.wav", size: 108 }, 403);
  await call(member, "PUT", `${stagingEndpoint}?id=${inFlight.id}&chunk=0`, wave(8), 403);
  await call(member, "POST", endpoint, { rights_confirmed: true, staging_path: formerlyMember }, 403);
  await updateDoc(doc(founder.db, "profiles", editor.uid), { muted_until: new Date(Date.now() + 60_000) });
  await call(editor, "GET", privateScope, null, 403);
  await call(editor, "POST", stagingEndpoint, { file_name: "muted.wav", size: 108 }, 403);
  await db.collection("profiles").doc(editor.uid).update({ muted_until: null });

  const proxy = new FormData();
  proxy.set("title", `Proxy Kirtan ${stamp}`);
  proxy.set("rightsConfirmed", "true");
  proxy.set("file", new Blob([wave(10)], { type: "audio/wav" }), "proxy.wav");
  assert.equal((await call(editor, "POST", "/api/kirtan-upload", proxy, 201)).track.status, "published");

  await call(editor, "PATCH", endpoint, { id: published.id, action: "hide", confirmed: true }, 200);
  await call(founder, "DELETE", endpoint, { id: published.id }, 400);
  await call(founder, "DELETE", endpoint, { id: published.id, confirmed: true }, 200);
  assert.equal((await db.collection("kirtan_tracks").doc(published.id).get()).exists, false);
  const logs = (await db.collection("moderation_logs").where("target_id", "==", published.id).get()).docs.map((entry) => entry.data());
  for (const action of ["publish_staged", "update", "replace_audio", "hide", "restore", "confirm_candidate", "delete"]) {
    assert.ok(logs.some((log) => log.action === "kirtan_track_" + action), "missing audit entry for " + action);
  }
  assert.equal(logs.find((log) => log.action === "kirtan_track_delete").moderator_uid, founder.uid);
  assert.equal(logs.find((log) => log.action === "kirtan_track_delete").reversible, false);
  assert.ok(logs.some((log) => log.moderator_role === "page_editor"));
  assert.ok(logs.some((log) => log.moderator_role === "sevadar"));
  console.log("Kirtan permissions passed: four roles, verified email, live promotion/revocation, sanctions, private staging, duplicate and copyright checks, archive lifecycle and audit.");
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await Promise.allSettled(clients.map(async ({ app, clientDb }) => {
    await terminate(clientDb);
    await deleteApp(app);
  }));
  await deleteAdmin(admin);
});
