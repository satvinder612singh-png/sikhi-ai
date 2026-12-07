const assert = require("node:assert/strict");
const { initializeApp: initializeAdmin, deleteApp: deleteAdmin } = require("firebase-admin/app");
const { getAuth: adminAuth } = require("firebase-admin/auth");
const { getFirestore: adminFirestore } = require("firebase-admin/firestore");
const { initializeApp, deleteApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = require("firebase/auth");
const {
  getFirestore, connectFirestoreEmulator, doc, collection, getDocFromServer,
  getDocsFromServer, setDoc, updateDoc, deleteDoc, query, where, terminate,
} = require("firebase/firestore");

const projectId = "demo-learnsikhi-kirtan";
const base = process.env.STUDY_CIRCLES_TEST_URL || "http://127.0.0.1:3195";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST || "", /^127\.0\.0\.1:\d+$/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:\d+$/);
const admin = initializeAdmin({ projectId });
const db = adminFirestore(admin);
const clients = [];
const stamp = Date.now();
const password = "Local-emulator-fixture-only";

function connect(name) {
  const app = initializeApp({ projectId, apiKey: "emulator-key", appId: "emulator-app" }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, "127.0.0.1", Number(process.env.FIRESTORE_EMULATOR_HOST.split(":")[1]));
  clients.push({ app, firestore });
  return { auth, firestore };
}

async function account(label, role, emailVerified = true) {
  const email = `${label}-${stamp}@example.test`;
  const user = await adminAuth(admin).createUser({ email, password, emailVerified, displayName: label });
  await db.collection("profiles").doc(user.uid).set({ id: user.uid, email, role, display_name: label });
  const client = connect(label);
  const session = await signInWithEmailAndPassword(client.auth, email, password);
  return { ...client, uid: user.uid, token: await session.user.getIdToken() };
}

async function request(actor, method, path, expected, body) {
  const headers = {};
  if (actor) headers.Authorization = `Bearer ${actor.token}`;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return { data, headers: response.headers };
}

const deny = promise => assert.rejects(promise, { code: "permission-denied" });
const root = "/api/study-circles";

async function verify() {
  const host = await account("host", "member");
  const member = await account("approved", "member");
  const pending = await account("pending", "member");
  const stranger = await account("stranger", "member");
  const moderator = await account("moderator", "sevadar");
  const scholar = await account("scholar", "scholar");
  const unverifiedModerator = await account("unverified-moderator", "sevadar", false);
  const guest = connect("signed-out");
  await request(null, "POST", root, 401, { title: "Unauthorised circle" });
  const create = async (visibility, approval_required = false) => (await request(host, "POST", root, 201, {
    title: `Test ${visibility} ${stamp}`, description: `Directory description for ${visibility} ${stamp}`, visibility, approval_required,
  })).data.circle;
  const privateCircle = await create("private");
  const publicCircle = await create("public", true);
  const openCircle = await create("public");
  const privateUrl = `${root}/${privateCircle.id}`;
  const publicUrl = `${root}/${publicCircle.id}`;
  const openUrl = `${root}/${openCircle.id}`;
  const action = (actor, url, name, expected, fields = {}) =>
    request(actor, "POST", url, expected, { action: name, ...fields });
  const direct = (actor, circle) => doc(actor.firestore, "study_circles", circle.id);

  for (const actor of [guest, host, member, pending, stranger, moderator, scholar]) {
    await deny(getDocFromServer(direct(actor, privateCircle)));
    await deny(getDocFromServer(direct(actor, publicCircle)));
    await deny(getDocsFromServer(query(collection(actor.firestore, "study_circles"), where("visibility", "==", "public"))));
  }
  await deny(setDoc(doc(member.firestore, "study_circles", "client-write"), { visibility: "public" }));
  await deny(updateDoc(direct(host, privateCircle), { visibility: "public" }));
  await deny(deleteDoc(direct(moderator, publicCircle)));

  for (const actor of [null, stranger, scholar, unverifiedModerator]) {
    await request(actor, "GET", privateUrl, 403);
  }
  assert.match((await request(host, "GET", privateUrl, 200)).headers.get("cache-control"), /no-store/);
  await action(member, privateUrl, "join", 200);
  await action(pending, privateUrl, "join", 200);
  await request(pending, "GET", privateUrl, 403);
  await action(stranger, privateUrl, "approve_member", 403, { targetUid: member.uid });
  await action(scholar, privateUrl, "remove_member", 403, { targetUid: member.uid });
  await action(host, privateUrl, "approve_member", 200, { targetUid: member.uid });
  const detail = (await request(member, "GET", privateUrl, 200)).data.circle;
  assert.deepEqual(detail.pending_members, []);
  assert.deepEqual(detail.pending_uids, []);
  assert.deepEqual((await action(member, privateUrl, "join", 200)).data.circle.pending_members, []);
  await deny(getDocFromServer(direct(member, privateCircle)));
  await action(member, privateUrl, "post_thread", 200, { body: "Private thread fixture" });
  await action(moderator, privateUrl, "post_thread", 403, { body: "Moderator is outside this circle" });
  assert.equal((await request(moderator, "GET", privateUrl, 200)).data.circle.threads.length, 1);
  await action(member, privateUrl, "schedule_session", 403, { title: "Member cannot host", scheduled_for: "tomorrow" });
  await action(moderator, privateUrl, "remove_member", 200, { targetUid: member.uid, reason: "Emulator test revocation" });
  await request(member, "GET", privateUrl, 403);
  await action(member, privateUrl, "post_thread", 403, { body: "Rejected after revocation" });
  const mine = (await request(member, "GET", root + "?mine=true", 200)).data.circles;
  assert.ok(!mine.some(circle => circle.id === privateCircle.id));
  await deny(getDocFromServer(direct(member, privateCircle)));

  await action(pending, publicUrl, "join", 200);
  assert.deepEqual((await request(null, "GET", publicUrl, 200)).data.circle.pending_members, []);
  assert.deepEqual((await request(null, "GET", publicUrl, 200)).data.circle.pending_uids, []);
  const concurrent = await Promise.all([
    action(member, openUrl, "join", 200), action(stranger, openUrl, "join", 200),
  ]);
  assert.equal(concurrent.length, 2);
  const open = (await request(host, "GET", openUrl, 200)).data.circle;
  assert.ok(open.member_uids.includes(member.uid) && open.member_uids.includes(stranger.uid));
  const reading = await action(member, openUrl, "add_reading_item", 200, { title: "Reading", href: "//example.test/no" });
  assert.equal(reading.data.circle.reading_list[0].href, undefined);

  const search = async actor => {
    const result = await request(actor, "GET", "/api/search", 200);
    assert.match(result.headers.get("cache-control"), /no-store/);
    const items = result.data.items;
    assert.ok(items.some(item => item.id === `pub-circle-${publicCircle.id}`));
    assert.ok(!JSON.stringify(items).includes(privateCircle.id));
    assert.ok(!JSON.stringify(items).includes("Private thread fixture"));
  };
  await search(null);
  await search(host);
  await search(moderator);
  await request(stranger, "DELETE", publicUrl, 403);
  await request(moderator, "DELETE", publicUrl, 200);
  const after = (await request(null, "GET", "/api/search", 200)).data.items;
  assert.ok(!after.some(item => item.id === `pub-circle-${publicCircle.id}`));

  await db.collection("profiles").doc(moderator.uid).update({ role: "member" });
  await request(moderator, "GET", privateUrl, 403);
  await action(moderator, privateUrl, "approve_member", 403, { targetUid: pending.uid });
  await request(moderator, "DELETE", privateUrl, 403);
  const audits = (await db.collection("moderation_logs").where("target_id", "==", privateCircle.id).get())
    .docs.map(entry => entry.data().action);
  assert.ok(audits.includes("private_study_circle_access"));
  assert.ok(audits.includes("study_circle_remove_member"));

  const workspace = "/api/workspace";
  await request(host, "PATCH", workspace, 200, { nitnem_prefs: { tradition: "comparative" } });
  await request(host, "PATCH", workspace, 200, { topic_operation: { scope: "academy", action: "add", topics: ["gurmukhi:release-fixture"] } });
  const ownerWorkspace = (await request(host, "GET", workspace, 200)).data.workspace;
  const memberWorkspace = (await request(member, "GET", workspace, 200)).data.workspace;
  assert.equal(ownerWorkspace.nitnem_prefs.tradition, "comparative");
  assert.ok(ownerWorkspace.learning_progress.completed_topics.includes("gurmukhi:release-fixture"));
  assert.equal(memberWorkspace.nitnem_prefs.tradition, "complete");
  console.log("Study Circles rules, privacy, revocation, moderation, search and Workspace regressions passed.");
}

verify().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await Promise.allSettled(clients.map(async client => { await terminate(client.firestore); await deleteApp(client.app); }));
  await deleteAdmin(admin);
});
