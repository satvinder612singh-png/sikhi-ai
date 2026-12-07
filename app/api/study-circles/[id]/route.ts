import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  MAX_ANNOUNCEMENTS,
  MAX_CIRCLE_DOC_BYTES,
  MAX_CIRCLE_MEMBERS,
  MAX_READING_ITEMS,
  MAX_SESSIONS,
  MAX_THREADS,
  STUDY_CIRCLES_COL,
  cleanCircleText,
  sanitizeCircleHref,
  sanitizeSocietyProfile,
  type StudyCircleAnnouncement,
  type StudyCircleMemberRef,
  type StudyCircleReadingItem,
  type StudyCircleRecord,
  type StudyCircleSession,
  type StudyCircleThreadMessage,
} from "@/lib/study-circles";
import {
  docToStudyCircle,
  resolveActorDisplayName,
} from "@/lib/study-circles-server";
import { addCacheEpochBumpToBatch } from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_READABLE_BYTES = MAX_CIRCLE_DOC_BYTES;
class CircleCapacityError extends Error {}

function circleForViewer(circle: StudyCircleRecord, uid: string, canManage: boolean): StudyCircleRecord {
  if (canManage) return circle;
  return { ...circle, pending_members: [], pending_uids: circle.pending_uids.filter(id => id === uid) };
}

function estimateBytes(obj: unknown): number {
  return Buffer.byteLength(JSON.stringify(obj), "utf8");
}

/**
 * GET /api/study-circles/[id]
 * Returns full circle details for public circles OR authorised members/hosts/moderators of private circles.
 * Non-member scholars receive 403 on private circles. Exceptional moderator access is audit-logged.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const canModerate = Boolean(auth.user?.emailVerified && auth.isModerator && !auth.isRestricted);

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Database unavailable." },
      { status: 503 }
    );
  }

  try {
    const ref = db.collection(STUDY_CIRCLES_COL).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "Study Circle not found." },
        { status: 404 }
      );
    }

    const circle = docToStudyCircle(
      snap.id,
      snap.data() as Record<string, unknown>
    );
    const uid = !auth.isRestricted ? auth.user?.id || "" : "";
    const isHost = Boolean(uid && circle.host_uid === uid);
    const isMember = Boolean(uid && (isHost || circle.member_uids.includes(uid)));

    if (circle.visibility === "private" && !isMember) {
      if (canModerate && auth.user) {
        const modName = await resolveActorDisplayName(
          db,
          auth.user.id,
          auth.user.email
        );
        await writeServerModerationLog({
          action: "private_study_circle_access",
          targetType: "study_circle",
          targetId: circle.id,
          reason: "Moderator oversight view of private Study Circle",
          moderatorUid: auth.user.id,
          moderatorName: modName,
          moderatorRole: auth.role,
          reversible: true,
        });
      } else {
        return NextResponse.json(
          {
            ok: false,
            error: "This private Study Circle is accessible only to approved members.",
          },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(
      { ok: true, circle: circleForViewer(circle, uid, isHost || canModerate) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to load Study Circle.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/study-circles/[id]
 * Moderated interactive actions on a Study Circle:
 * - join, leave, approve_member, reject_member, remove_member
 * - post_thread, delete_thread, add_reading_item, schedule_session, post_announcement, report
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const canModerate = Boolean(auth.user?.emailVerified && auth.isModerator && !auth.isRestricted);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { ok: false, error: "This account is currently restricted." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const action = String(body.action || "").trim();
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Database unavailable." },
      { status: 503 }
    );
  }

  const ref = db.collection(STUDY_CIRCLES_COL).doc(id);

  try {
    const uid = auth.user.id;
    const actorName = await resolveActorDisplayName(db, uid, auth.user.email);
    let audit: Parameters<typeof writeServerModerationLog>[0] | undefined;
    const response = await db.runTransaction(async transaction => {
      audit = undefined;
      const snap = await transaction.get(ref);
      if (!snap.exists) {
        return NextResponse.json(
          { ok: false, error: "Study Circle not found." },
          { status: 404 }
        );
      }

      const circle = docToStudyCircle(
        snap.id,
        snap.data() as Record<string, unknown>
      );

      const actorBadge =
        auth.role === "scholar"
          ? "Verified Scholar"
          : auth.role === "founder"
            ? "Founder"
            : auth.role === "sevadar"
              ? "Moderator"
              : undefined;
      const isHost = circle.host_uid === uid;
      const isHostOrMod = isHost || canModerate;
      const isMember = isHost || circle.member_uids.includes(uid);
      const nowIso = new Date().toISOString();
      const view = (record: StudyCircleRecord) => circleForViewer(record, uid, isHostOrMod);
      const update = (patch: Record<string, unknown>) => {
        if (estimateBytes({ ...circle, ...patch }) > MAX_READABLE_BYTES) {
          throw new CircleCapacityError();
        }
        transaction.update(ref, patch);
      };

      if (action === "join") {
        if (isMember) {
          return NextResponse.json({ ok: true, circle: view(circle), message: "Already a member." });
        }
        if (circle.member_uids.length >= MAX_CIRCLE_MEMBERS) {
          return NextResponse.json(
            { ok: false, error: "Study Circle has reached member capacity." },
            { status: 400 }
          );
        }

        const memberEntry: StudyCircleMemberRef = {
          uid,
          display_name: actorName,
          role: auth.role,
          joined_at: nowIso,
        };

        if (circle.visibility === "private" || circle.approval_required) {
          if (circle.pending_uids.includes(uid)) {
            return NextResponse.json({ ok: true, message: "Membership request is pending host review." });
          }
          if (circle.pending_uids.length >= MAX_CIRCLE_MEMBERS) {
            return NextResponse.json({ ok: false, error: "Membership queue is full." }, { status: 409 });
          }
          const nextPendingUids = [...circle.pending_uids, uid];
          const nextPendingMembers = [...circle.pending_members, memberEntry];
          update({
            pending_uids: nextPendingUids,
            pending_members: nextPendingMembers,
            updated_at: Timestamp.now(),
          });
          return NextResponse.json({
            ok: true,
            pending: true,
            message: "Membership request submitted for host approval.",
          });
        }

        const nextUids = [...circle.member_uids, uid];
        const nextMembers = [...circle.members, memberEntry];
        update({
          member_uids: nextUids,
          members: nextMembers,
          updated_at: Timestamp.now(),
        });
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, member_uids: nextUids, members: nextMembers }),
        });
      }

      if (action === "leave") {
        if (isHost) {
          return NextResponse.json(
            { ok: false, error: "Circle host cannot leave; delete the circle instead." },
            { status: 400 }
          );
        }
        const nextUids = circle.member_uids.filter((u) => u !== uid);
        const nextMembers = circle.members.filter((m) => m.uid !== uid);
        const nextPendingUids = circle.pending_uids.filter((u) => u !== uid);
        const nextPendingMembers = circle.pending_members.filter((m) => m.uid !== uid);
        update({
          member_uids: nextUids,
          members: nextMembers,
          pending_uids: nextPendingUids,
          pending_members: nextPendingMembers,
          updated_at: Timestamp.now(),
        });
        return NextResponse.json({ ok: true });
      }

      if (
        action === "approve_member" ||
        action === "reject_member" ||
        action === "remove_member"
      ) {
        if (!isHostOrMod) {
          return NextResponse.json(
            {
              ok: false,
              error:
                "Only the Study Circle host or platform moderators can manage membership approvals.",
            },
            { status: 403 }
          );
        }
        const targetUid = String(body.targetUid || "").trim();
        if (!targetUid || targetUid === circle.host_uid) {
          return NextResponse.json(
            { ok: false, error: "Invalid member identifier." },
            { status: 400 }
          );
        }

        if (action === "approve_member") {
          const applicant = circle.pending_members.find((m) => m.uid === targetUid);
          if (!applicant && !circle.pending_uids.includes(targetUid)) {
            return NextResponse.json(
              { ok: false, error: "Applicant not found in pending queue." },
              { status: 404 }
            );
          }
          if (circle.member_uids.length >= MAX_CIRCLE_MEMBERS) {
            return NextResponse.json({ ok: false, error: "Study Circle has reached member capacity." }, { status: 409 });
          }
          const nextUids = Array.from(new Set([...circle.member_uids, targetUid]));
          const nextMembers = [
            ...circle.members.filter((m) => m.uid !== targetUid),
            applicant || {
              uid: targetUid,
              display_name: "Sangat Member",
              role: "member",
              joined_at: nowIso,
            },
          ];
          const nextPendingUids = circle.pending_uids.filter((u) => u !== targetUid);
          const nextPendingMembers = circle.pending_members.filter(
            (m) => m.uid !== targetUid
          );
          update({
            member_uids: nextUids,
            members: nextMembers,
            pending_uids: nextPendingUids,
            pending_members: nextPendingMembers,
            updated_at: Timestamp.now(),
          });
          return NextResponse.json({
            ok: true,
            circle: {
              ...circle,
              member_uids: nextUids,
              members: nextMembers,
              pending_uids: nextPendingUids,
              pending_members: nextPendingMembers,
            },
          });
        }

        if (action === "reject_member") {
          const nextPendingUids = circle.pending_uids.filter((u) => u !== targetUid);
          const nextPendingMembers = circle.pending_members.filter(
            (m) => m.uid !== targetUid
          );
          update({
            pending_uids: nextPendingUids,
            pending_members: nextPendingMembers,
            updated_at: Timestamp.now(),
          });
          return NextResponse.json({
            ok: true,
            circle: {
              ...circle,
              pending_uids: nextPendingUids,
              pending_members: nextPendingMembers,
            },
          });
        }

        // remove_member
        const nextUids = circle.member_uids.filter((u) => u !== targetUid);
        const nextMembers = circle.members.filter((m) => m.uid !== targetUid);
        update({
          member_uids: nextUids,
          members: nextMembers,
          updated_at: Timestamp.now(),
        });
        if (!isHost && canModerate) {
          audit = {
            action: "study_circle_remove_member",
            targetType: "study_circle",
            targetId: circle.id,
            reason: cleanCircleText(body.reason, 200) || `Removed member ${targetUid}`,
            moderatorUid: uid,
            moderatorName: actorName,
            moderatorRole: auth.role,
            reversible: true,

          };
        }
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, member_uids: nextUids, members: nextMembers }),
        });
      }

      if (action === "report") {
        const reason = cleanCircleText(body.reason, 400);
        if (reason.length < 5) {
          return NextResponse.json(
            { ok: false, error: "Please specify the reason for reporting (5+ chars)." },
            { status: 400 }
          );
        }
        if (circle.visibility === "private" && !isMember && !canModerate) {
          return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
        }
        audit = {
          action: "study_circle_report",
          targetType: body.threadId ? "study_circle_thread" : "study_circle",
          targetId: body.threadId ? `${circle.id}:${String(body.threadId)}` : circle.id,
          reason,
          moderatorUid: uid,
          moderatorName: actorName,
          moderatorRole: auth.role,
          reversible: true,

          };
        return NextResponse.json({
          ok: true,
          message: "Report logged for moderator review.",
        });
      }

      // Require membership for collaborative posts on both public and private circles
      if (!isMember && !(canModerate && action === "delete_thread")) {
        return NextResponse.json(
          {
            ok: false,
            error: "Join this Study Circle first to participate in discussions.",
          },
          { status: 403 }
        );
      }

      if (action === "post_thread") {
        const msgTitle = cleanCircleText(body.title, 120);
        const msgBody = cleanCircleText(body.body, 1500);
        if (msgBody.length < 3) {
          return NextResponse.json(
            { ok: false, error: "Please write at least 3 characters." },
            { status: 400 }
          );
        }
        // Simple anti-spam guard against identical rapid repeat posts
        const recentDuplicate = circle.threads.find(
          (th) =>
            th.author_uid === uid &&
            th.body.trim().toLowerCase() === msgBody.toLowerCase() &&
            Date.now() - Date.parse(th.created_at) < 60_000
        );
        if (recentDuplicate) {
          return NextResponse.json(
            { ok: false, error: "Duplicate message detected; wait a moment before reposting." },
            { status: 429 }
          );
        }

        const nextMsg: StudyCircleThreadMessage = {
          id: `thr_${crypto.randomUUID().slice(0, 10)}`,
          author_uid: uid,
          author_name: actorName,
          ...(actorBadge ? { author_badge: actorBadge } : {}),
          ...(msgTitle ? { title: msgTitle } : {}),
          body: msgBody,
          created_at: nowIso,
        };
        const nextThreads = [nextMsg, ...circle.threads].slice(0, MAX_THREADS);
        const updated = { ...circle, threads: nextThreads, updated_at: nowIso };
        if (estimateBytes(updated) > MAX_READABLE_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Study Circle storage cap reached." },
            { status: 413 }
          );
        }
        update({ threads: nextThreads, updated_at: Timestamp.now() });
        return NextResponse.json({ ok: true, circle: view(updated) });
      }

      if (action === "delete_thread") {
        const threadId = String(body.threadId || "").trim();
        const target = circle.threads.find((th) => th.id === threadId);
        if (!target) {
          return NextResponse.json(
            { ok: false, error: "Thread message not found." },
            { status: 404 }
          );
        }
        if (target.author_uid !== uid && !isHostOrMod) {
          return NextResponse.json(
            { ok: false, error: "Not authorised to delete this message." },
            { status: 403 }
          );
        }
        const nextThreads = circle.threads.filter((th) => th.id !== threadId);
        update({ threads: nextThreads, updated_at: Timestamp.now() });
        if (target.author_uid !== uid && isHostOrMod) {
          audit = {
            action: "study_circle_delete_thread",
            targetType: "study_circle_thread",
            targetId: `${circle.id}:${threadId}`,
            reason: cleanCircleText(body.reason, 200) || "Host/moderator thread removal",
            moderatorUid: uid,
            moderatorName: actorName,
            moderatorRole: auth.role,
            reversible: false,

          };
        }
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, threads: nextThreads }),
        });
      }

      if (action === "add_reading_item") {
        // Host, Moderators, OR approved Verified Scholars / members can add shared reading items
        const itemTitle = cleanCircleText(body.title, 140);
        const citation = cleanCircleText(body.citation, 200);
        const href = sanitizeCircleHref(body.href);
        if (itemTitle.length < 3) {
          return NextResponse.json(
            { ok: false, error: "Reading title is required (3+ chars)." },
            { status: 400 }
          );
        }
        const nextItem: StudyCircleReadingItem = {
          id: `read_${crypto.randomUUID().slice(0, 10)}`,
          title: itemTitle,
          ...(citation ? { citation } : {}),
          ...(href ? { href } : {}),
          added_by_uid: uid,
          added_by_name: actorName,
          ...(actorBadge ? { added_by_badge: actorBadge } : {}),
          added_at: nowIso,
        };
        const nextList = [nextItem, ...circle.reading_list].slice(0, MAX_READING_ITEMS);
        update({ reading_list: nextList, updated_at: Timestamp.now() });
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, reading_list: nextList }),
        });
      }

      if (action === "schedule_session") {
        if (!isHostOrMod) {
          return NextResponse.json(
            { ok: false, error: "Only the Study Circle host can schedule sessions." },
            { status: 403 }
          );
        }
        const sessionTitle = cleanCircleText(body.title, 120);
        const scheduledFor = cleanCircleText(body.scheduled_for, 80);
        const format =
          body.format === "in_person" || body.format === "hybrid"
            ? body.format
            : "online";
        const notes = cleanCircleText(body.notes, 300);
        if (sessionTitle.length < 3 || scheduledFor.length < 3) {
          return NextResponse.json(
            { ok: false, error: "Session title and date/time are required." },
            { status: 400 }
          );
        }
        const nextSession: StudyCircleSession = {
          id: `ses_${crypto.randomUUID().slice(0, 10)}`,
          title: sessionTitle,
          scheduled_for: scheduledFor,
          format,
          ...(notes ? { notes } : {}),
          created_by_uid: uid,
        };
        const nextSessions = [nextSession, ...circle.sessions].slice(0, MAX_SESSIONS);
        update({ sessions: nextSessions, updated_at: Timestamp.now() });
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, sessions: nextSessions }),
        });
      }

      if (action === "post_announcement") {
        if (!isHostOrMod) {
          return NextResponse.json(
            { ok: false, error: "Only the Study Circle host can post announcements." },
            { status: 403 }
          );
        }
        const annTitle = cleanCircleText(body.title, 120);
        const annBody = cleanCircleText(body.body, 800);
        if (annTitle.length < 3 || annBody.length < 3) {
          return NextResponse.json(
            { ok: false, error: "Announcement title and text are required." },
            { status: 400 }
          );
        }
        const nextAnn: StudyCircleAnnouncement = {
          id: `ann_${crypto.randomUUID().slice(0, 10)}`,
          title: annTitle,
          body: annBody,
          posted_by_uid: uid,
          posted_by_name: actorName,
          created_at: nowIso,
        };
        const nextAnns = [nextAnn, ...circle.announcements].slice(0, MAX_ANNOUNCEMENTS);
        update({ announcements: nextAnns, updated_at: Timestamp.now() });
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, announcements: nextAnns }),
        });
      }

      if (action === "update_society_profile") {
        if (!isHostOrMod) {
          return NextResponse.json(
            { ok: false, error: "Only the host or moderators may update Sikh Society details." },
            { status: 403 }
          );
        }
        if (circle.category !== "university_society") {
          return NextResponse.json(
            { ok: false, error: "Sikh Society profile is reserved for University Sikh Societies." },
            { status: 400 }
          );
        }
        const canVerifySociety = auth.isAdmin || auth.isModerator;
        const preservedVerified = Boolean(circle.society_profile?.verified_society);
        const nextProfile = sanitizeSocietyProfile(
          body.society_profile,
          canVerifySociety,
          preservedVerified
        );
        update({
          society_profile: nextProfile ?? null,
          updated_at: Timestamp.now(),
        });
        return NextResponse.json({
          ok: true,
          circle: view({ ...circle, society_profile: nextProfile }),
          message: "University Sikh Society profile updated.",
        });
      }

      return NextResponse.json(
        { ok: false, error: `Unsupported action '${action}'.` },
        { status: 400 }
      );
    });
    if (audit) await writeServerModerationLog(audit);
    return response;
  } catch (err) {
    if (err instanceof CircleCapacityError) {
      return NextResponse.json({ ok: false, error: "Study Circle storage cap reached." }, { status: 413 });
    }
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Study Circle update failed.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const canModerate = Boolean(auth.user?.emailVerified && auth.isModerator && !auth.isRestricted);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  if (auth.isRestricted) {
    return NextResponse.json({ ok: false, error: "This account is restricted." }, { status: 403 });
  }
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Database unavailable." },
      { status: 503 }
    );
  }

  try {
    const ref = db.collection(STUDY_CIRCLES_COL).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
    }
    const circle = docToStudyCircle(snap.id, snap.data() as Record<string, unknown>);
    if (circle.host_uid !== auth.user.id && !canModerate) {
      return NextResponse.json(
        { ok: false, error: "Only the host or moderators may delete this Study Circle." },
        { status: 403 }
      );
    }

    const batch = db.batch();
    batch.delete(ref);
    if (circle.visibility === "public") {
      addCacheEpochBumpToBatch(db, batch, "universal_search");
    }
    await batch.commit();
    if (circle.host_uid !== auth.user.id && canModerate) {
      const modName = await resolveActorDisplayName(
        db,
        auth.user.id,
        auth.user.email
      );
      await writeServerModerationLog({
        action: "study_circle_delete",
        targetType: "study_circle",
        targetId: circle.id,
        reason: "Moderator removal of Study Circle",
        moderatorUid: auth.user.id,
        moderatorName: modName,
        moderatorRole: auth.role,
        reversible: false,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to delete Study Circle." },
      { status: 500 }
    );
  }
}
