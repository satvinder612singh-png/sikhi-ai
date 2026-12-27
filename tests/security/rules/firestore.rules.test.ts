/**
 * Firestore security-rules regression tests (Lane A, S12).
 *
 * REQUIRES the Firebase emulator:  npm run test:rules
 * (firebase emulators:exec starts Firestore and sets FIRESTORE_EMULATOR_HOST.)
 * Uses synthetic users only. Skipped automatically when no emulator is running
 * so `npm test` stays green on machines without Java / emulator downloads.
 */
import fs from "node:fs";
import path from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, collection, query, where, limit, serverTimestamp } from "firebase/firestore";

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const FOUNDER = "satvinder612singh@gmail.com"; // hard-coded Founder identity inside firestore.rules
const d = emulator ? describe : describe.skip;

let env: RulesTestEnvironment;

d("firestore.rules — Lane A hardening", () => {
  beforeAll(async () => {
    const [host, port] = (emulator as string).split(":");
    env = await initializeTestEnvironment({
      projectId: "demo-learnsikhi-rules",
      firestore: {
        host,
        port: Number(port),
        rules: fs.readFileSync(path.resolve(__dirname, "../../../firestore.rules"), "utf8"),
      },
    });
  });
  afterAll(async () => env?.cleanup());
  beforeEach(async () => env.clearFirestore());

  const member = (uid: string, email = `${uid}@example.test`) =>
    env.authenticatedContext(uid, { email, email_verified: true }).firestore();

  const seedProfile = (uid: string, data: Record<string, unknown> = {}) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "profiles", uid), { id: uid, display_name: uid, bio: "", role: "member", ...data });
    });

  describe("profile role badge cannot impersonate staff", () => {
    const base = (uid: string, badge: string) => ({
      id: uid,
      display_name: "Name",
      bio: "bio",
      sangat_profile: { role_badge: badge },
      updated_at: serverTimestamp(),
    });

    it.each(["Founder", "Verified Scholar", "Sevadar", "Administrator"])("create with badge %j is denied", async (badge) => {
      await assertFails(setDoc(doc(member("u1"), "profiles", "u1"), base("u1", badge)));
    });

    it("create with an allowed badge succeeds (Profile Studio keeps working)", async () => {
      await assertSucceeds(setDoc(doc(member("u1"), "profiles", "u1"), base("u1", "Gurbani Learner")));
    });

    it("update to a privileged badge is denied", async () => {
      await seedProfile("u1", { sangat_profile: { role_badge: "Sangat Member" } });
      await assertFails(updateDoc(doc(member("u1"), "profiles", "u1"), { sangat_profile: { role_badge: "Founder" }, updated_at: serverTimestamp() }));
    });

    it("an unrelated update is not blocked by a legacy badge already stored", async () => {
      await seedProfile("u1", { sangat_profile: { role_badge: "Legacy Custom Badge" } });
      await assertSucceeds(updateDoc(doc(member("u1"), "profiles", "u1"), { bio: "new bio", updated_at: serverTimestamp() }));
    });

    it("still cannot self-promote role / ban fields", async () => {
      await seedProfile("u1");
      await assertFails(updateDoc(doc(member("u1"), "profiles", "u1"), { role: "founder", updated_at: serverTimestamp() }));
    });
  });

  describe("handles are server-claimed; direct profile writes cannot take or invent one", () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), "usernames", "khalsa"), { username: "khalsa", user_id: "owner" });
      });
    });
    it("denied for another user (any letter case)", async () => {
      await seedProfile("attacker");
      await assertFails(updateDoc(doc(member("attacker"), "profiles", "attacker"), { username: "khalsa", updated_at: serverTimestamp() }));
      await assertFails(updateDoc(doc(member("attacker"), "profiles", "attacker"), { username: "KHALSA", updated_at: serverTimestamp() }));
    });
    it("allowed only for a handle the owner has already claimed on the server", async () => {
      await seedProfile("owner");
      await assertSucceeds(updateDoc(doc(member("owner"), "profiles", "owner"), { username: "khalsa", updated_at: serverTimestamp() }));
    });
    it("an UNCLAIMED handle can no longer be written directly (must go through /api/profiles)", async () => {
      await seedProfile("someone");
      await assertFails(updateDoc(doc(member("someone"), "profiles", "someone"), { username: "free_name", updated_at: serverTimestamp() }));
      await assertFails(setDoc(doc(member("newbie"), "profiles", "newbie"), { id: "newbie", username: "free_name", display_name: "N", bio: "", updated_at: serverTimestamp() }));
    });
    it("a legacy profile keeps working: unchanged username is fine, other fields update normally", async () => {
      await seedProfile("legacy", { username: "oldhandle" });
      await assertSucceeds(updateDoc(doc(member("legacy"), "profiles", "legacy"), { bio: "updated", updated_at: serverTimestamp() }));
      await assertSucceeds(updateDoc(doc(member("legacy"), "profiles", "legacy"), { username: "oldhandle", updated_at: serverTimestamp() }));
      await assertFails(updateDoc(doc(member("legacy"), "profiles", "legacy"), { username: "other_unclaimed", updated_at: serverTimestamp() }));
    });
  });

  describe("role_applications are server-created only", () => {
    const application = (uid: string) => ({
      applicant_uid: uid,
      applicant_name: "Applicant Name",
      requested_role: "scholar",
      status: "pending",
      statement: "I have studied Gurbani for many years and wish to serve.",
      is_admin: true, // injected extra field
    });
    it("direct client create is denied (even with a valid-looking payload)", async () => {
      await assertFails(setDoc(doc(member("u1"), "role_applications", "app1"), application("u1")));
    });
    it("applicants can still read their own; Founder can still review", async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), "role_applications", "app1"), { applicant_uid: "u1", status: "pending", requested_role: "scholar" });
      });
      await assertSucceeds(getDoc(doc(member("u1"), "role_applications", "app1")));
      await assertFails(getDoc(doc(member("u2"), "role_applications", "app1")));
      await assertSucceeds(updateDoc(doc(member("founder", FOUNDER), "role_applications", "app1"), { status: "approved", reviewed_by_uid: "founder", review_note: "ok", reviewed_by_name: "F", reviewed_at: serverTimestamp() }));
    });
  });

  describe("Sangat directory is opt-in (directory_listed)", () => {
    beforeEach(async () => {
      await seedProfile("listed", { directory_listed: true });
      await seedProfile("quiet");
    });
    it("other members can read a listed profile but not an unlisted one", async () => {
      await assertSucceeds(getDoc(doc(member("viewer"), "profiles", "listed")));
      await assertFails(getDoc(doc(member("viewer"), "profiles", "quiet")));
    });
    it("the owner can always read their own profile", async () => {
      await assertSucceeds(getDoc(doc(member("quiet"), "profiles", "quiet")));
    });
    it("member lists must ask for listed profiles only", async () => {
      await assertSucceeds(getDocs(query(collection(member("viewer"), "profiles"), where("directory_listed", "==", true), limit(30))));
      await assertFails(getDocs(query(collection(member("viewer"), "profiles"), limit(30))));
    });
    it("the owner can opt in or out, but only with true or false", async () => {
      await assertSucceeds(updateDoc(doc(member("quiet"), "profiles", "quiet"), { directory_listed: true, updated_at: serverTimestamp() }));
      await assertSucceeds(updateDoc(doc(member("quiet"), "profiles", "quiet"), { directory_listed: false, updated_at: serverTimestamp() }));
      await assertFails(updateDoc(doc(member("quiet"), "profiles", "quiet"), { directory_listed: "yes", updated_at: serverTimestamp() }));
      await assertFails(updateDoc(doc(member("viewer"), "profiles", "quiet"), { directory_listed: true, updated_at: serverTimestamp() }));
    });
  });

  describe("the archived Lounge, private messages and friend requests", () => {
    const pair = "amrit_bani", at = "2026-01-01T00:00:00.000Z", who = (uid: string) => ({ uid, display_name: uid });
    const request = (status: string, from = "amrit", to = "bani", id = pair) => ({ id, participants: [from, to].sort(), from_uid: from, to_uid: to, status, from_profile: who(from), to_profile: who(to), created_at: at, updated_at: at });
    const thread = { id: pair, participants: ["amrit", "bani"], participant_profiles: {}, last_message: "kept", last_sender_uid: "amrit", last_message_at: at, unread_counts: {}, created_at: at, updated_at: at };
    const post = (id: string, uid: string) => ({ id, channel: "open-thoughts", parent_id: null, author_uid: uid, author_name: uid, author_handle: uid, author_role: "member", author_avatar_preset: "khanda", author_avatar_url: null, body: "A synthetic post", reactions: {}, created_at: at });
    const seed = async (status = "accepted") => {
      for (const uid of ["amrit", "bani", "charan"]) await seedProfile(uid);
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, "friend_requests", pair), request(status));
        await setDoc(doc(db, "dm_threads", pair), thread);
        await setDoc(doc(db, "dm_threads", pair, "messages", "m1"), { sender_uid: "amrit", text: "kept", created_at: at });
        await setDoc(doc(db, "vichaars", "v1"), post("v1", "amrit"));
      });
    };
    /** The same writes, with the archive switch on: they must pass, so a refusal above is the switch and nothing else. */
    const withChat = async (run: (as: (uid: string) => ReturnType<typeof member>) => Promise<void>) => {
      const [host, port] = (emulator as string).split(":"), rules = fs.readFileSync(path.resolve(__dirname, "../../../firestore.rules"), "utf8");
      const opened = rules.replace(/(function sangatChatOpen\(\) \{\s*return )false;/, "$1true;");
      expect(opened).not.toBe(rules);
      const main = env;
      env = await initializeTestEnvironment({ projectId: "demo-learnsikhi-rules-open", firestore: { host, port: Number(port), rules: opened } });
      try { await env.clearFirestore(); await seed(); await run(member); } finally { await env.cleanup(); env = main; }
    };
    const writes = (as: (uid: string) => ReturnType<typeof member>): [string, () => Promise<unknown>][] => [
      ["a friend request", () => setDoc(doc(as("amrit"), "friend_requests", "amrit_charan"), request("pending", "amrit", "charan", "amrit_charan"))],
      ["a message", () => setDoc(doc(as("bani"), "dm_threads", pair, "messages", "m2"), { sender_uid: "bani", text: "new", created_at: at })],
      ["a conversation update", () => updateDoc(doc(as("bani"), "dm_threads", pair), { last_message: "new", last_sender_uid: "bani", updated_at: at })],
      ["a Lounge post", () => setDoc(doc(as("bani"), "vichaars", "v2"), post("v2", "bani"))],
      ["a Lounge edit", () => updateDoc(doc(as("amrit"), "vichaars", "v1"), { body: "changed", edited_at: at })],
      ["a Lounge reaction", () => updateDoc(doc(as("bani"), "vichaars", "v1"), { reactions: { heart: ["bani"] } })],
    ];
    it("nothing new can be written, even by calling the database directly", async () => {
      await seed();
      for (const [name, write] of writes(member)) await assertFails(write()).catch(() => { throw new Error(`${name} was allowed`); });
      await seed("pending");
      await assertFails(updateDoc(doc(member("bani"), "friend_requests", pair), { status: "accepted", updated_at: at }));
    });
    it("the same writes pass when the switch is on", async () => {
      await withChat(async (as) => { for (const [name, write] of writes(as)) await assertSucceeds(write()).catch((e) => { throw new Error(`${name}: ${e}`); }); });
    });
    it("what was sent is kept and is readable by the same people as before", async () => {
      await seed();
      for (const uid of ["amrit", "bani"]) {
        expect((await getDoc(doc(member(uid), "dm_threads", pair, "messages", "m1"))).data()?.text).toBe("kept");
        await assertSucceeds(getDoc(doc(member(uid), "friend_requests", pair)));
      }
      await assertFails(getDoc(doc(member("charan"), "dm_threads", pair, "messages", "m1")));
      await assertFails(getDoc(doc(member("charan"), "friend_requests", pair)));
      await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "vichaars", "v1")));
    });
    it("members can still remove their own post, and nobody else’s", async () => {
      await seed();
      await assertFails(deleteDoc(doc(member("bani"), "vichaars", "v1")));
      await assertSucceeds(deleteDoc(doc(member("amrit"), "vichaars", "v1")));
    });
  });

  describe("regressions for things that must keep working", () => {
    it("anyone can still create a seva request with the whitelisted fields only", async () => {
      const guest = env.unauthenticatedContext().firestore();
      await assertSucceeds(addDoc(collection(guest, "seva_requests"), { topic_category: "Kirtan", details: "Please help", contact: null, created_at: serverTimestamp() }));
      await assertFails(addDoc(collection(guest, "seva_requests"), { topic_category: "Kirtan", details: "x", extra: 1 }));
    });
    it("default-deny still applies to unknown collections", async () => {
      await assertFails(setDoc(doc(member("u1"), "some_new_collection", "x"), { a: 1 }));
    });
    it("the client cannot write the usernames claim map or site_state directly", async () => {
      await assertFails(setDoc(doc(member("u1"), "usernames", "mine"), { username: "mine", user_id: "u1" }));
      await assertFails(setDoc(doc(member("f", FOUNDER), "site_state", "x"), { a: 1 }));
    });
  });

  it("research collections cannot be read or written from a browser, even by the Founder's own account", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "khoji_items", "record--a"), { status: "published" }); });
    const founder = env.authenticatedContext("founder", { email: FOUNDER, email_verified: true }).firestore();
    for (const db of [env.unauthenticatedContext().firestore(), env.authenticatedContext("m1").firestore(), founder]) {
      await assertFails(getDoc(doc(db, "khoji_items", "record--a")));
      await assertFails(getDocs(query(collection(db, "khoji_items"), where("status", "==", "published"), limit(5))));
      for (const name of ["khoji_items", "khoji_texts", "khoji_log", "paper_checks", "paper_reviews", "research_papers"]) await assertFails(setDoc(doc(db, name, "x"), { status: "published" }));
    }
  });
});
