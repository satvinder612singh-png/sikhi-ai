/* Seeds the LOCAL emulators (Auth + Firestore) and the running preview server with SYNTHETIC data.
 * It talks to the app through its normal validated APIs as the test Founder. Never touches production. */
const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const data = require("./seed-data.cjs");
const req = createRequire(resolve("package.json"));

async function run({ base, project, cred }) {
  if (!/^demo-/.test(project)) throw new Error("Refusing to seed a non-demo project: " + project);
  for (const k of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) if (!process.env[k]) throw new Error(k + " must point at the local emulator.");
  const { initializeApp, cert } = req("firebase-admin/app");
  const { getAuth } = req("firebase-admin/auth");
  const { getFirestore } = req("firebase-admin/firestore");
  const app = initializeApp({ projectId: project, credential: cert({ projectId: project, clientEmail: cred.clientEmail, privateKey: cred.privateKey }) }, "preview-seed");
  const auth = getAuth(app), db = getFirestore(app);

  for (const a of [...data.accounts, ...data.sampleMembers]) {
    await auth.createUser({ uid: a.uid, email: a.email, password: data.PASSWORD, emailVerified: true, displayName: a.name }).catch((e) => { if (!/already/.test(e.message)) throw e; });
    await db.collection("profiles").doc(a.uid).set({ id: a.uid, role: a.role, display_name: a.name, onboarding_completed: true, email: a.email }, { merge: true });
  }

  const founder = data.accounts[0];
  const res = await fetch("http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST + "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-emulator-key", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: founder.email, password: data.PASSWORD, returnSecureToken: true }) });
  if (!res.ok) throw new Error("Could not sign in the test Founder: " + res.status);
  const headers = { "content-type": "application/json", authorization: "Bearer " + (await res.json()).idToken };
  const call = async (path, body, method = "POST") => {
    const r = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(path + " " + (body?.action || "") + " -> " + r.status + " " + JSON.stringify(j.error || j).slice(0, 300));
    return j;
  };

  // Learning academy
  const imp = await call("/api/learning", { action: "import_commit", format: "json", content: JSON.stringify({ items: data.items, pathways: data.pathways }) });
  // Imports can never carry approval (by design), so the Founder approves each sample item.
  for (const it of data.items) await call("/api/learning", { action: "approve", id: it.id });
  for (const p of data.pathways) await call("/api/learning", { action: "pathway_publish", id: p.id });
  const learning = await (await fetch(base + "/api/learning")).json().catch(() => ({}));

  // Pages (reusable blocks), a hidden page, a draft, and a recycle-bin item
  let state = (await call("/api/cms?mode=editor", undefined, "GET")).published;
  const publish = async (pages) => { state = (await call("/api/cms", { action: "publish", mode: "management", pages, expectedVersion: state.version })).published; };
  await publish([...Object.values(state.pages || {}), ...data.pages]);
  await publish(Object.values(state.pages).filter((p) => p.slug !== "sample-retired"));
  // Founder-style on-page edits (added sections + a banner), published together without a single declared mode.
  state = (await call("/api/cms", { action: "publish", pages: Object.values(state.pages), sections: { ...(state.sections || {}), ...data.sections }, announcement: data.announcement, expectedVersion: state.version })).published;
  // Adding a block changes a page's structure, which belongs to the Management area (Content mode only edits
  // existing words). Declaring "content" here was the cause of the earlier 403.
  await call("/api/cms", sampleDraftRequest(state));

  return { imported: imp.imported ?? imp.report?.items, learningItems: (learning.items || []).length, pathways: (learning.pathways || []).length, pages: Object.keys(state.pages).length, recycled: (state.recycleBin || []).length };
}
/**
 * The sample draft: one block added to the welcome page. It states the live version (and its identity) it is built
 * on and that no draft existed yet, as every editor write must (Fix Pack 3); without that the server refuses it.
 */
function sampleDraftRequest(state) {
  return {
    action: "save_draft",
    mode: "management",
    expectedVersion: state.version,
    ...(state.revisionId ? { expectedRevisionId: state.revisionId, baseRevisionId: state.revisionId } : {}),
    expectedDraftRevision: null,
    pages: Object.values(state.pages).map((p) =>
      p.slug === "sample-welcome"
        ? { ...p, blocks: [...p.blocks, { id: "draft-note", type: "paragraph", text: "DRAFT: this sentence is only in the draft until you publish." }] }
        : p
    ),
  };
}
module.exports = { run, sampleDraftRequest };
