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
  MAX_COMPLETED_TOPICS,
  MAX_SAVED_ITEMS,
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
  type SavedWorkspaceItem,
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
      : operation?.scope === "khoji"
        ? /^khoji:[a-z0-9-]{1,80}$/.test(topic)
        : pathwayIds.includes(topic);
    const topics = operation?.topics;
    if (operation !== undefined && (!operation ||
        !["academy", "pathways", "khoji"].includes(String(operation.scope)) ||
        !["add", "remove", "reset"].includes(String(operation.action)) ||
        !Array.isArray(topics) || topics.length > 100 ||
        topics.some(topic => typeof topic !== "string" || !isTopic(topic)))) {
      return NextResponse.json({ error: "Invalid learning progress operation." }, { status: 400 });
    }

    const savedItemOpRaw = body.saved_item_operation;
    let parsedSavedItemOp:
      | { action: "add"; item: SavedWorkspaceItem }
      | { action: "remove"; id: string }
      | { action: "move"; id: string; folder: string }
      | null = null;
    if (savedItemOpRaw !== undefined) {
      if (body.saved_items !== undefined) {
        return NextResponse.json(
          { error: "Cannot combine saved_items and saved_item_operation in one request." },
          { status: 400 }
        );
      }
      if (!savedItemOpRaw || typeof savedItemOpRaw !== "object" || Array.isArray(savedItemOpRaw)) {
        return NextResponse.json({ error: "Invalid saved item operation." }, { status: 400 });
      }
      const opObj = savedItemOpRaw as Record<string, unknown>;
      if (opObj.action === "add") {
        const rawItem = opObj.item;
        if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
          return NextResponse.json({ error: "Invalid saved item payload." }, { status: 400 });
        }
        const rawId = String((rawItem as Record<string, unknown>).id || "").trim();
        const sanitized = sanitizeSavedItems([rawItem])[0];
        if (!rawId || !sanitized) {
          return NextResponse.json({ error: "Saved item requires a valid id, title, and link." }, { status: 400 });
        }
        parsedSavedItemOp = { action: "add", item: sanitized };
      } else if (opObj.action === "remove") {
        const targetId = String(opObj.id || "").trim().slice(0, 120);
        if (!targetId) {
          return NextResponse.json({ error: "Saved item id is required for removal." }, { status: 400 });
        }
        parsedSavedItemOp = { action: "remove", id: targetId };
      } else if (opObj.action === "move") {
        const targetId = String(opObj.id || "").trim().slice(0, 120);
        const targetFolder = String(opObj.folder || "").trim().replace(/\s+/g, " ").slice(0, 50);
        if (!targetId || !targetFolder) {
          return NextResponse.json(
            { error: "Saved item id and target board folder are required." },
            { status: 400 }
          );
        }
        parsedSavedItemOp = { action: "move", id: targetId, folder: targetFolder };
      } else {
        return NextResponse.json({ error: "Unsupported saved item action." }, { status: 400 });
      }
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
      if (parsedSavedItemOp) {
        if (parsedSavedItemOp.action === "add") {
          const alreadyExists = current.saved_items.some(
            (entry) => entry.id === parsedSavedItemOp.item.id
          );
          if (!alreadyExists) {
            if (current.saved_items.length >= MAX_SAVED_ITEMS) {
              return NextResponse.json(
                {
                  ok: false,
                  code: "SAVED_ITEMS_LIMIT_REACHED",
                  limit: MAX_SAVED_ITEMS,
                  count: current.saved_items.length,
                  error: `Saved limit reached (${MAX_SAVED_ITEMS} items). Remove a saved item first to add another.`,
                  workspace: current,
                },
                { status: 409 }
              );
            }
            updatedRecord.saved_items = [
              parsedSavedItemOp.item,
              ...current.saved_items,
            ];
          }
        } else if (parsedSavedItemOp.action === "remove") {
          updatedRecord.saved_items = current.saved_items.filter(
            (entry) => entry.id !== parsedSavedItemOp.id
          );
        } else if (parsedSavedItemOp.action === "move") {
          const found = current.saved_items.some(
            (entry) => entry.id === parsedSavedItemOp.id
          );
          if (!found) {
            return NextResponse.json(
              { ok: false, error: "Saved item not found." },
              { status: 404 }
            );
          }
          updatedRecord.saved_items = current.saved_items.map((entry) =>
            entry.id === parsedSavedItemOp.id
              ? { ...entry, folder: parsedSavedItemOp.folder }
              : entry
          );
        }
      }

      if (operation && Array.isArray(topics)) {
        const currentTopics = current.learning_progress.completed_topics;
        const nextTopics = operation.action === "add"
          ? Array.from(new Set([...currentTopics, ...topics]))
          : currentTopics.filter(topic => operation.action === "reset" ? !isTopic(topic) : !topics.includes(topic));
        updatedRecord.learning_progress.completed_topics = nextTopics.slice(0, MAX_COMPLETED_TOPICS);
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
