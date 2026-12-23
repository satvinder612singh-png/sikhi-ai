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
import { doc, getDoc, getDocs, setDoc, updateDoc, addDoc, collection, query, where, limit, serverTimestamp } from "firebase/firestore";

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
      for (const name of ["khoji_items", "khoji_texts", "khoji_log"]) await assertFails(setDoc(doc(db, name, "x"), { status: "published" }));
    }
  });
});
