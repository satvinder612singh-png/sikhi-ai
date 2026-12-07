import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getSafeAdminDb, getVerifiedUserWithRole, writeServerModerationLog } from "@/lib/firebase/admin";
import {
  MAX_COLLECTION_ITEMS,
  RESEARCH_COLLECTIONS_COL,
  cleanPlainText,
  slugifyCollectionTitle,
  type ResearchCollectionItem,
} from "@/lib/research-studio";
import { automationFailure, automationJson, automationResponse } from "@/lib/automation-http";
import { AutomationError, parseAutomationDraft, parseAutomationReport } from "@/lib/automation-input";
import { automationQueue, canReviewAutomation, configureAutomation, requestAutomationSourceChange, reviewAutomationDraft, submitAutomationDrafts } from "@/lib/automation-store";
import { collectPublisherFeeds, configureFeedCollection } from "@/lib/feed-collector";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function staff(req: Request) {
  // Require the Studio's Firebase bearer token; do not accept cookie-only mutations.
  if (!/^Bearer [A-Za-z0-9_.-]{1,4096}$/.test(req.headers.get("authorization") || "")) {
    throw new AutomationError("Firebase sign-in is required.", 401);
  }
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user) throw new AutomationError("Firebase sign-in is required.", 401);
  if (!canReviewAutomation(auth)) throw new AutomationError("Verified editorial access is required.", 403);
  const { db } = getSafeAdminDb();
  if (!db) throw new AutomationError("Automation Centre is temporarily unavailable.", 503);
  return { db, founder: auth.isAdmin, uid: auth.user.id, role: auth.role };
}

export async function GET(req: Request) {
  try {
    const { db, founder } = await staff(req);
    const params = new URL(req.url).searchParams;
    return automationResponse(await automationQueue(db, founder, params.get("cursor"), params.get("view")));
  } catch (error) {
    return automationFailure(error);
  }
}

export async function POST(req: Request) {
  try {
    const { db, founder, uid, role } = await staff(req);
    const payload = await automationJson(req);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new AutomationError("Expected an action object.");
    const input = payload as Record<string, unknown>;
    if (input.action === "import") {
      const origin = typeof input.report === "string" && !/^[{\[]/.test(input.report.trim()) ? "markdown" : "json";
      return automationResponse(await submitAutomationDrafts(db, parseAutomationReport(input.report), { editor: uid, origin }), 201);
    }
    if (input.action === "create") {
      return automationResponse(await submitAutomationDrafts(db, [parseAutomationDraft(input.draft)], { editor: uid }), 201);
    }
    if (input.action === "request_source_change") {
      return automationResponse(await requestAutomationSourceChange(db, uid, true, input), 201);
    }
    if (["collect_feeds", "configure_feed_collection", "issue_feed_scheduler", "issue", "revoke", "set_enabled",
      "set_scheduled_publishing", "set_limits", "save_publisher"].includes(String(input.action))) {
      if (!founder) throw new AutomationError("Only the Founder can manage automation credentials and ingestion.", 403);
      if (input.action === "collect_feeds") return automationResponse(await collectPublisherFeeds(db, { founder: uid }));
      if (input.action === "configure_feed_collection") return automationResponse(await configureFeedCollection(db, uid, input));
      return automationResponse(await configureAutomation(db, uid, input));
    }
    if (input.action === "transfer_to_research") {
      const draftId = String(input.id || "").trim();
      if (!draftId) throw new AutomationError("Draft id is required.");
      const draftSnap = await db.collection("automation_drafts").doc(draftId).get();
      if (!draftSnap.exists) throw new AutomationError("Automation draft not found.", 404);
      const draftData = draftSnap.data() as Record<string, unknown>;
      if (draftData.state === "rejected") {
        throw new AutomationError("Rejected drafts cannot be transferred to Research Studio.", 409);
      }

      const requestedCollectionId = String(input.collectionId || "").trim();
      let colRef = requestedCollectionId
        ? db.collection(RESEARCH_COLLECTIONS_COL).doc(requestedCollectionId)
        : null;
      let colSnap = colRef ? await colRef.get() : null;

      if (colRef && colSnap) {
        if (!colSnap.exists) throw new AutomationError("Target research collection not found.", 404);
        const ownerUid = String(colSnap.data()?.owner_uid || "");
        if (ownerUid !== uid && !founder) {
          throw new AutomationError("You can only transfer into your own research collection.", 403);
        }
      } else {
        const autoSlug = slugifyCollectionTitle(
          "Automation Research Discoveries",
          uid.slice(0, 8).toLowerCase()
        );
        const existingSnap = await db
          .collection(RESEARCH_COLLECTIONS_COL)
          .where("slug", "==", autoSlug)
          .limit(1)
          .get();
        if (!existingSnap.empty) {
          colSnap = existingSnap.docs[0];
          colRef = colSnap.ref;
        } else {
          const newId = `rcol_${crypto.randomUUID().slice(0, 12)}`;
          colRef = db.collection(RESEARCH_COLLECTIONS_COL).doc(newId);
          const nowTs = Timestamp.now();
          await colRef.set({
            id: newId,
            slug: slugifyCollectionTitle("Automation Research Discoveries", uid.slice(0, 8).toLowerCase()),
            owner_uid: uid,
            owner_name: "Learn Sikhi Editorial",
            owner_role: founder ? "founder" : "editor",
            title: "Automation Research Discoveries",
            description: "Curated discoveries transferred from the Automation Centre for scholarly verification.",
            visibility: "private",
            folders: ["General", "Historical Sources", "Academic Review"],
            tags: ["automation", "research"],
            items: [],
            item_count: 0,
            created_at: nowTs,
            updated_at: nowTs,
          });
          colSnap = await colRef.get();
        }
      }

      const colData = (colSnap.data() || {}) as Record<string, unknown>;
      const existingItems = (Array.isArray(colData.items) ? colData.items : []) as ResearchCollectionItem[];
      const alreadyTransferred = existingItems.some((it) => it.automation_draft_id === draftId);
      if (alreadyTransferred) {
        return automationResponse({
          transferred: false,
          duplicate: true,
          collectionId: colRef!.id,
          slug: String(colData.slug || colRef!.id),
        });
      }
      if (existingItems.length >= MAX_COLLECTION_ITEMS) {
        throw new AutomationError(`Target collection reached ${MAX_COLLECTION_ITEMS} items limit.`, 400);
      }

      const nowIso = new Date().toISOString();
      const newItem: ResearchCollectionItem = {
        id: `item_${crypto.randomUUID().slice(0, 10)}`,
        kind: "external_resource",
        title: cleanPlainText(draftData.title, 200) || "Automation Research Discovery",
        folder: "Historical Sources",
        summary: cleanPlainText(draftData.summary || draftData.description || draftData.notes, 2500),
        gurmukhi_text: null,
        translation: null,
        transcription_note: null,
        image_url: null,
        source_url: typeof draftData.sourceUrl === "string"
          ? draftData.sourceUrl
          : typeof draftData.url === "string"
            ? draftData.url
            : null,
        source_attribution: cleanPlainText(draftData.attribution || draftData.sourceName || "Automation Centre", 200),
        source_classification: "secondary",
        claim_status: "ai_assisted",
        copyright_status: cleanPlainText(draftData.copyright || "Verify Rights Before Reuse", 100),
        ocr_status: "none",
        tags: Array.isArray(draftData.tags)
          ? draftData.tags.map((t) => cleanPlainText(String(t), 32).toLowerCase()).filter(Boolean).slice(0, 10)
          : ["automation"],
        citations: [],
        annotations: [],
        automation_draft_id: draftId,
        added_at: nowIso,
      };

      const nextItems = [newItem, ...existingItems];
      await colRef!.set(
        {
          items: nextItems,
          item_count: nextItems.length,
          updated_at: Timestamp.now(),
        },
        { merge: true }
      );

      await writeServerModerationLog({
        action: "automation_transferred_to_research",
        targetType: "automation_draft",
        targetId: draftId,
        reason: `Transferred draft "${newItem.title}" into collection ${colRef!.id}`,
        moderatorUid: uid,
        moderatorName: founder ? "Founder" : "Editorial Staff",
        moderatorRole: role,
      });

      return automationResponse({
        transferred: true,
        duplicate: false,
        collectionId: colRef!.id,
        slug: String(colData.slug || colRef!.id),
        itemId: newItem.id,
      }, 201);
    }
    return automationResponse(await reviewAutomationDraft(db, uid, input));
  } catch (error) {
    return automationFailure(error);
  }
}
