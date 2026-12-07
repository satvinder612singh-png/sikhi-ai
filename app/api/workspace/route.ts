import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { LEARNING_PATHWAYS } from "@/lib/learning-pathways";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  MAX_WORKSPACE_BYTES,
  normalizeWorkspaceDoc,
  sanitizeEducationalInterests,
  sanitizeFavKirtanIds,
  sanitizeFollowedResearchers,
  sanitizeGurbaniBookmarks,
  sanitizeHiddenWidgets,
  sanitizeHomeHiddenWidgets,
  sanitizeHomeWidgetOrder,
  sanitizeKirtanPlaylists,
  sanitizeLearningProgress,
  sanitizeNitnemPrefs,
  sanitizePersonalNotes,
  sanitizeReadingHistory,
  sanitizeSavedItems,
  sanitizeSavedVocabulary,
  sanitizeWidgetOrder,
  type UserWorkspaceRecord,
} from "@/lib/user-workspace";

export async function GET(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { error: "Authentication required to access your personal workspace." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { error: "This account is currently restricted." },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { error: error || "Database unavailable." },
      { status: 500 }
    );
  }

  try {
    const snap = await db.collection("user_workspaces").doc(auth.user.id).get();
    if (!snap.exists) {
      return NextResponse.json({
        ok: true,
        workspace: normalizeWorkspaceDoc(auth.user.id, null),
      });
    }
    const data = snap.data() || {};
    const updatedIso = serializeTimestamp(data.updated_at);
    return NextResponse.json({
      ok: true,
      workspace: normalizeWorkspaceDoc(auth.user.id, data, updatedIso),
    });
  } catch (err) {
    console.error("[GET /api/workspace] Failed:", err);
    return NextResponse.json(
      { error: "Failed to load personal workspace." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { error: "Authentication required to update your personal workspace." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { error: "This account is currently restricted." },
      { status: 403 }
    );
  }

  const rawText = await req.text().catch(() => "");
  if (!rawText) {
    return NextResponse.json({ error: "Empty request body." }, { status: 400 });
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_WORKSPACE_BYTES) {
    return NextResponse.json(
      { error: "Workspace payload exceeds the 400 KB personal storage limit." },
      { status: 413 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { error: error || "Database unavailable." },
      { status: 500 }
    );
  }

  try {
    const uid = auth.user.id;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Expected a workspace object." }, { status: 400 });
    }
    const operation = body.topic_operation as Record<string, unknown> | undefined;
    const pathwayIds = LEARNING_PATHWAYS.flatMap(pathway => pathway.lessons.map(lesson => lesson.id));
    const isTopic = (topic: string) => operation?.scope === "academy"
      ? /^gurmukhi:[a-z0-9_-]{1,50}$/i.test(topic)
      : pathwayIds.includes(topic);
    const topics = operation?.topics;
    if (operation !== undefined && (!operation ||
        !["academy", "pathways"].includes(String(operation.scope)) ||
        !["add", "remove", "reset"].includes(String(operation.action)) ||
        !Array.isArray(topics) || topics.length > 100 ||
        topics.some(topic => typeof topic !== "string" || !isTopic(topic)))) {
      return NextResponse.json({ error: "Invalid learning progress operation." }, { status: 400 });
    }
    const docRef = db.collection("user_workspaces").doc(uid);
    return await db.runTransaction(async transaction => {
      const snap = await transaction.get(docRef);
      const existingRaw = snap.exists ? snap.data() || {} : {};
      const current = normalizeWorkspaceDoc(
        uid,
        existingRaw,
        snap.exists ? serializeTimestamp(existingRaw.updated_at) : undefined
      );

      const nextPrivacy =
        body.privacy && typeof body.privacy === "object"
          ? {
              record_reading_history:
                typeof (body.privacy as Record<string, unknown>).record_reading_history ===
                "boolean"
                  ? Boolean((body.privacy as Record<string, unknown>).record_reading_history)
                  : current.privacy.record_reading_history,
              record_search_history:
                typeof (body.privacy as Record<string, unknown>).record_search_history ===
                "boolean"
                  ? Boolean((body.privacy as Record<string, unknown>).record_search_history)
                  : current.privacy.record_search_history,
              show_recent_searches:
                typeof (body.privacy as Record<string, unknown>).show_recent_searches ===
                "boolean"
                  ? Boolean((body.privacy as Record<string, unknown>).show_recent_searches)
                  : current.privacy.show_recent_searches,
            }
          : current.privacy;

      const layoutRaw =
        body.dashboard_layout && typeof body.dashboard_layout === "object"
          ? (body.dashboard_layout as Record<string, unknown>)
          : null;

      const nextLayout = layoutRaw
        ? {
            widget_order:
              layoutRaw.widget_order !== undefined
                ? sanitizeWidgetOrder(layoutRaw.widget_order)
                : current.dashboard_layout.widget_order,
            hidden_widgets:
              layoutRaw.hidden_widgets !== undefined
                ? sanitizeHiddenWidgets(layoutRaw.hidden_widgets)
                : current.dashboard_layout.hidden_widgets,
            compact_mode:
              typeof layoutRaw.compact_mode === "boolean"
                ? layoutRaw.compact_mode
                : current.dashboard_layout.compact_mode,
            home_widget_order:
              layoutRaw.home_widget_order !== undefined
                ? sanitizeHomeWidgetOrder(layoutRaw.home_widget_order)
                : sanitizeHomeWidgetOrder(current.dashboard_layout.home_widget_order),
            home_hidden_widgets:
              layoutRaw.home_hidden_widgets !== undefined
                ? sanitizeHomeHiddenWidgets(layoutRaw.home_hidden_widgets)
                : sanitizeHomeHiddenWidgets(current.dashboard_layout.home_hidden_widgets),
            educational_interests:
              layoutRaw.educational_interests !== undefined
                ? sanitizeEducationalInterests(layoutRaw.educational_interests)
                : sanitizeEducationalInterests(
                    current.dashboard_layout.educational_interests
                  ),
          }
        : current.dashboard_layout;

      const nextReadingHistory =
        body.reading_history !== undefined
          ? nextPrivacy.record_reading_history
            ? sanitizeReadingHistory(body.reading_history)
            : current.reading_history
          : current.reading_history;

      const updatedRecord: UserWorkspaceRecord = {
        uid,
        gurbani_bookmarks:
          body.gurbani_bookmarks !== undefined
            ? sanitizeGurbaniBookmarks(body.gurbani_bookmarks)
            : current.gurbani_bookmarks,
        saved_items:
          body.saved_items !== undefined
            ? sanitizeSavedItems(body.saved_items)
            : current.saved_items,
        kirtan_playlists:
          body.kirtan_playlists !== undefined
            ? sanitizeKirtanPlaylists(body.kirtan_playlists)
            : current.kirtan_playlists,
        favourite_kirtan_ids:
          body.favourite_kirtan_ids !== undefined
            ? sanitizeFavKirtanIds(body.favourite_kirtan_ids)
            : current.favourite_kirtan_ids,
        followed_researchers:
          body.followed_researchers !== undefined
            ? sanitizeFollowedResearchers(body.followed_researchers)
            : current.followed_researchers,
        personal_notes:
          body.personal_notes !== undefined
            ? sanitizePersonalNotes(body.personal_notes)
            : current.personal_notes,
        reading_history: nextReadingHistory,
        learning_progress:
          body.learning_progress !== undefined
            ? sanitizeLearningProgress(body.learning_progress, current.learning_progress)
            : current.learning_progress,
        dashboard_layout: nextLayout,
        privacy: nextPrivacy,
        nitnem_prefs:
          body.nitnem_prefs !== undefined
            ? sanitizeNitnemPrefs(body.nitnem_prefs, current.nitnem_prefs)
            : current.nitnem_prefs,
        saved_vocabulary:
          body.saved_vocabulary !== undefined
            ? sanitizeSavedVocabulary(body.saved_vocabulary)
            : current.saved_vocabulary,
        updated_at: new Date().toISOString(),
      };
      if (operation && Array.isArray(topics)) {
        const currentTopics = current.learning_progress.completed_topics;
        const nextTopics = operation.action === "add"
          ? Array.from(new Set([...currentTopics, ...topics]))
          : currentTopics.filter(topic => operation.action === "reset" ? !isTopic(topic) : !topics.includes(topic));
        updatedRecord.learning_progress.completed_topics = nextTopics.slice(0, 100);
      }

      const persistedBytes = Buffer.byteLength(JSON.stringify(updatedRecord), "utf8");
      if (persistedBytes > MAX_WORKSPACE_BYTES) {
        return NextResponse.json(
          { error: "Workspace record exceeds the 400 KB storage limit." },
          { status: 413 }
        );
      }

      transaction.set(docRef, {
        ...updatedRecord,
        updated_at: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({
        ok: true,
        workspace: updatedRecord,
      });
    });
  } catch (err) {
    console.error("[PATCH /api/workspace] Failed:", err);
    return NextResponse.json(
      { error: "Failed to save personal workspace." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { error: "This account is currently restricted." },
      { status: 403 }
    );
  }

  const scope = req.nextUrl.searchParams.get("scope") || "";
  if (scope !== "history" && scope !== "all") {
    return NextResponse.json(
      { error: "Invalid delete scope. Use scope=history or scope=all." },
      { status: 400 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { error: error || "Database unavailable." },
      { status: 500 }
    );
  }

  try {
    const docRef = db.collection("user_workspaces").doc(auth.user.id);
    if (scope === "history") {
      const snap = await docRef.get();
      if (snap.exists) {
        await docRef.set(
          {
            reading_history: [],
            updated_at: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
      const nextSnap = await docRef.get();
      const workspace = normalizeWorkspaceDoc(
        auth.user.id,
        nextSnap.exists ? nextSnap.data() || {} : null
      );
      return NextResponse.json({
        ok: true,
        scope: "history",
        workspace,
      });
    }

    await docRef.delete();
    await writeServerModerationLog({
      action: "workspace_deleted",
      targetType: "user_workspace",
      targetId: auth.user.id,
      reason: "User deleted their personal workspace data.",
      moderatorUid: auth.user.id,
      moderatorName: auth.user.email || auth.user.id,
      moderatorRole: auth.role,
    });

    return NextResponse.json({
      ok: true,
      scope: "all",
      workspace: normalizeWorkspaceDoc(auth.user.id, null),
    });
  } catch (err) {
    console.error("[DELETE /api/workspace] Failed:", err);
    return NextResponse.json(
      { error: "Failed to delete workspace data." },
      { status: 500 }
    );
  }
}
