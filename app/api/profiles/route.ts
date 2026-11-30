import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedSessionUser,
  serializeTimestamp,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface UserProfileRecord {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  role?: string;
  avatar_url: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  x_url: string | null;
  substack_url: string | null;
  website_url: string | null;
  sangat_profile?: {
    display_name?: string;
    handle?: string;
    role_badge?: string;
    bio?: string;
    avatar_preset?: string;
    custom_avatar_data_url?: string | null;
    accent_color?: string;
    interests?: string[];
  };
  created_at: string;
  updated_at: string;
}

function sanitizeUrl(raw: unknown): string | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  const candidate = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeUsername(raw: unknown, fallbackId: string): string {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return cleaned || `member_${fallbackId.slice(0, 8)}`;
}

function docToProfile(
  id: string,
  data: Record<string, unknown>
): UserProfileRecord {
  const social = (data.social_links || {}) as Record<string, unknown>;
  const sp = (data.sangat_profile || {}) as Record<string, unknown>;
  return {
    id: String(data.id || id),
    username: String(data.username || sp.handle || sanitizeUsername("", id)),
    display_name: String(data.display_name || sp.display_name || "Sangat Member"),
    bio: String(data.bio || sp.bio || ""),
    avatar_url:
      typeof data.avatar_url === "string" && data.avatar_url.trim()
        ? data.avatar_url
        : typeof sp.custom_avatar_data_url === "string" &&
            sp.custom_avatar_data_url.trim()
          ? sp.custom_avatar_data_url
          : null,
    instagram_url:
      typeof data.instagram_url === "string"
        ? data.instagram_url
        : typeof social.instagram_url === "string"
          ? social.instagram_url
          : null,
    linkedin_url:
      typeof data.linkedin_url === "string"
        ? data.linkedin_url
        : typeof social.linkedin_url === "string"
          ? social.linkedin_url
          : null,
    x_url:
      typeof data.x_url === "string"
        ? data.x_url
        : typeof social.x_url === "string"
          ? social.x_url
          : null,
    substack_url:
      typeof data.substack_url === "string"
        ? data.substack_url
        : typeof social.substack_url === "string"
          ? social.substack_url
          : null,
    website_url:
      typeof data.website_url === "string"
        ? data.website_url
        : typeof social.website_url === "string"
          ? social.website_url
          : null,
    sangat_profile: {
      display_name: typeof sp.display_name === "string" ? sp.display_name : undefined,
      handle: typeof sp.handle === "string" ? sp.handle : undefined,
      role_badge: typeof sp.role_badge === "string" ? sp.role_badge : undefined,
      bio: typeof sp.bio === "string" ? sp.bio : undefined,
      avatar_preset: typeof sp.avatar_preset === "string" ? sp.avatar_preset : undefined,
      custom_avatar_data_url:
        typeof data.avatar_url === "string" && data.avatar_url.trim()
          ? data.avatar_url
          : typeof sp.custom_avatar_data_url === "string"
            ? sp.custom_avatar_data_url
            : null,
      accent_color: typeof sp.accent_color === "string" ? sp.accent_color : undefined,
      interests: Array.isArray(sp.interests)
        ? sp.interests.map((x) => String(x || "")).filter(Boolean)
        : undefined,
    },
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

export interface PublicSangatMember {
  uid: string;
  username: string;
  display_name: string;
  bio: string;
  role: "founder" | "sevadar" | "verified_organizer" | "scholar" | "member";
  role_badge: string;
  avatar_preset: string;
  avatar_url: string | null;
  accent_color: string;
  interests: string[];
  updated_at: string;
}

function resolveMemberRole(
  rawRole: unknown,
  rawBadge: unknown
): PublicSangatMember["role"] {
  const roleVal = String(rawRole || "").trim().toLowerCase();
  if (
    roleVal === "founder" ||
    roleVal === "sevadar" ||
    roleVal === "verified_organizer" ||
    roleVal === "scholar" ||
    roleVal === "member"
  ) {
    return roleVal;
  }
  const badgeVal = String(rawBadge || "").trim().toLowerCase();
  if (badgeVal.includes("founder")) return "founder";
  if (badgeVal.includes("sevadar")) return "sevadar";
  if (badgeVal.includes("organizer")) return "verified_organizer";
  if (badgeVal.includes("scholar")) return "scholar";
  return "member";
}

const ROLE_PRIORITY: Record<PublicSangatMember["role"], number> = {
  founder: 0,
  sevadar: 1,
  scholar: 2,
  verified_organizer: 3,
  member: 4,
};

export async function GET(req: NextRequest) {
  const isDirectory = req.nextUrl.searchParams.get("directory") === "true";
  if (isDirectory) {
    const { db } = getSafeAdminDb();
    if (!db) {
      return NextResponse.json(
        { ok: true, members: [] as PublicSangatMember[] },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    try {
      const snap = await db.collection("profiles").limit(60).get();
      const members: PublicSangatMember[] = [];
      for (const docSnap of snap.docs) {
        const data = (docSnap.data() || {}) as Record<string, unknown>;
        if (data.is_banned === true) continue;
        const sp = (data.sangat_profile || {}) as Record<string, unknown>;
        const role = resolveMemberRole(data.role, sp.role_badge);
        const rawAvatar =
          typeof data.avatar_url === "string" && data.avatar_url.trim()
            ? data.avatar_url.trim()
            : typeof sp.custom_avatar_data_url === "string" &&
                sp.custom_avatar_data_url.trim()
              ? sp.custom_avatar_data_url.trim()
              : null;

        members.push({
          uid: docSnap.id,
          username: String(
            sp.handle || data.username || sanitizeUsername("", docSnap.id)
          ),
          display_name: String(
            sp.display_name || data.display_name || "Sangat Member"
          ),
          bio: String(sp.bio || data.bio || ""),
          role,
          role_badge: String(
            sp.role_badge ||
              (role === "founder"
                ? "Founder"
                : role === "sevadar"
                  ? "Sevadar"
                  : role === "scholar"
                    ? "Scholar"
                    : role === "verified_organizer"
                      ? "Verified Organizer"
                      : "Sangat Member")
          ),
          avatar_preset:
            typeof sp.avatar_preset === "string" && sp.avatar_preset
              ? sp.avatar_preset
              : "khanda-crest",
          avatar_url: rawAvatar,
          accent_color:
            typeof sp.accent_color === "string" && sp.accent_color
              ? sp.accent_color
              : "darbar-gold",
          interests: Array.isArray(sp.interests)
            ? sp.interests.map((x) => String(x || "").trim()).filter(Boolean)
            : [],
          updated_at: serializeTimestamp(data.updated_at || data.created_at),
        });
      }

      members.sort((a, b) => {
        const tierDiff = ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role];
        if (tierDiff !== 0) return tierDiff;
        return Date.parse(b.updated_at) - Date.parse(a.updated_at);
      });

      return NextResponse.json(
        { ok: true, members },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    } catch {
      return NextResponse.json(
        { ok: true, members: [] as PublicSangatMember[] },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  const lookup = (req.nextUrl.searchParams.get("id") || "").trim();
  const { user: currentUser } = await getVerifiedSessionUser(req);
  const targetKey = lookup || currentUser?.id || "";

  if (!targetKey) {
    return NextResponse.json(
      { ok: false, error: "Not signed in and no profile id specified." },
      { status: 400 }
    );
  }

  const { db } = getSafeAdminDb();
  if (db) {
    try {
      // 1. Direct doc lookup by UID
      const byIdSnap = await db.collection("profiles").doc(targetKey).get();
      if (byIdSnap.exists) {
        return NextResponse.json(
          {
            ok: true,
            profile: docToProfile(
              byIdSnap.id,
              byIdSnap.data() as Record<string, unknown>
            ),
          },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }

      // 2. O(1) lookup via usernames/{username}
      const lowerKey = targetKey.toLowerCase();
      const unameSnap = await db.collection("usernames").doc(lowerKey).get();
      if (unameSnap.exists) {
        const uid = String(unameSnap.data()?.user_id || "");
        if (uid) {
          const profSnap = await db.collection("profiles").doc(uid).get();
          if (profSnap.exists) {
            return NextResponse.json(
              {
                ok: true,
                profile: docToProfile(
                  profSnap.id,
                  profSnap.data() as Record<string, unknown>
                ),
              },
              { headers: { "Cache-Control": "no-store, max-age=0" } }
            );
          }
        }
      }

      // 3. Fallback query by username field
      const byUname = await db
        .collection("profiles")
        .where("username", "==", lowerKey)
        .limit(1)
        .get();
      if (!byUname.empty) {
        const first = byUname.docs[0];
        return NextResponse.json(
          {
            ok: true,
            profile: docToProfile(
              first.id,
              first.data() as Record<string, unknown>
            ),
          },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }
    } catch {
      // fall through to default shell
    }
  }

  const isSelf = Boolean(currentUser && currentUser.id === targetKey);
  const defaultName =
    isSelf && currentUser?.email
      ? currentUser.email.split("@")[0]
      : targetKey.replace(/[_-]+/g, " ");

  const shell: UserProfileRecord = {
    id: targetKey,
    username: sanitizeUsername(defaultName, targetKey),
    display_name: defaultName || "Sangat Member",
    bio: "",
    avatar_url: null,
    instagram_url: null,
    linkedin_url: null,
    x_url: null,
    substack_url: null,
    website_url: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return NextResponse.json(
    { ok: true, profile: shell, isDefaultShell: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: NextRequest) {
  const { user: currentUser } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized: Sign in required to update your profile.",
      },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const nowTs = Timestamp.fromDate(new Date(nowIso));
    const username = sanitizeUsername(
      body.username || currentUser.email?.split("@")[0],
      currentUser.id
    );

    const profileRef = db.collection("profiles").doc(currentUser.id);
    const existingSnap = await profileRef.get();
    const prevUsername = existingSnap.exists
      ? String(existingSnap.data()?.username || "").toLowerCase()
      : "";
    const existingAvatar = existingSnap.exists
      ? typeof existingSnap.data()?.avatar_url === "string"
        ? (existingSnap.data()?.avatar_url as string)
        : null
      : null;

    const record: UserProfileRecord = {
      id: currentUser.id,
      username,
      display_name:
        String(body.display_name || "").trim().slice(0, 80) ||
        currentUser.email?.split("@")[0] ||
        "Sangat Member",
      bio: String(body.bio || "").trim().slice(0, 500),
      avatar_url:
        body.avatar_url === null
          ? null
          : typeof body.avatar_url === "string" && body.avatar_url.trim()
            ? body.avatar_url.trim().slice(0, 1000)
            : existingAvatar,
      instagram_url: sanitizeUrl(body.instagram_url),
      linkedin_url: sanitizeUrl(body.linkedin_url),
      x_url: sanitizeUrl(body.x_url),
      substack_url: sanitizeUrl(body.substack_url),
      website_url: sanitizeUrl(body.website_url),
      created_at: nowIso,
      updated_at: nowIso,
    };

    const batch = db.batch();
    batch.set(
      profileRef,
      {
        ...record,
        social_links: {
          instagram_url: record.instagram_url,
          linkedin_url: record.linkedin_url,
          x_url: record.x_url,
          substack_url: record.substack_url,
          website_url: record.website_url,
        },
        created_at: existingSnap.exists
          ? existingSnap.data()?.created_at || nowTs
          : nowTs,
        updated_at: nowTs,
      },
      { merge: true }
    );

    if (prevUsername && prevUsername !== username) {
      batch.delete(db.collection("usernames").doc(prevUsername));
    }
    batch.set(
      db.collection("usernames").doc(username),
      {
        username,
        user_id: currentUser.id,
        profile_ref: profileRef,
      },
      { merge: true }
    );
    await batch.commit();

    return NextResponse.json(
      { ok: true, profile: record },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to save profile.",
      },
      { status: 500 }
    );
  }
}
