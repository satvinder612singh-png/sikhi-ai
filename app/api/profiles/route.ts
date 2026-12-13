import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedSessionUser,
  getVerifiedUserWithRole,
  serializeTimestamp,
} from "@/lib/firebase/admin";
import { invalidatePublicContentCache } from "@/lib/public-content-cache";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface PublishedWorkLink {
  title: string;
  url: string;
}

export interface UserProfileRecord {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  role: PublicSangatMember["role"];
  avatar_url: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  x_url: string | null;
  substack_url: string | null;
  website_url: string | null;
  research_interests?: string;
  academic_affiliations?: string;
  traditional_education?: string;
  languages_scripts?: string;
  published_works?: PublishedWorkLink[];
  orcid_id?: string | null;
  qualifications?: string;
  onboarding_completed?: boolean;
  /** Whether the member chose to appear in the Sangat directory. */
  directory_listed?: boolean;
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

function sanitizePublishedWorks(raw: unknown): PublishedWorkLink[] {
  if (!Array.isArray(raw)) return [];
  const out: PublishedWorkLink[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const title = String(rec.title || "").trim().slice(0, 160);
    const url = sanitizeUrl(rec.url);
    if (title && url) {
      out.push({ title, url });
    }
  }
  return out;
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
    role: resolveMemberRole(data.role),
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
    research_interests:
      typeof data.research_interests === "string" ? data.research_interests : "",
    academic_affiliations:
      typeof data.academic_affiliations === "string"
        ? data.academic_affiliations
        : "",
    traditional_education:
      typeof data.traditional_education === "string"
        ? data.traditional_education
        : "",
    languages_scripts:
      typeof data.languages_scripts === "string" ? data.languages_scripts : "",
    published_works: sanitizePublishedWorks(data.published_works),
    orcid_id:
      typeof data.orcid_id === "string" &&
      /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(data.orcid_id.trim())
        ? data.orcid_id.trim()
        : null,
    qualifications:
      typeof data.qualifications === "string" ? data.qualifications : "",
    onboarding_completed: data.onboarding_completed === true,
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
    directory_listed: data.directory_listed === true,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

export interface PublicSangatMember {
  uid: string;
  username: string;
  display_name: string;
  bio: string;
  role:
    | "founder"
    | "sevadar"
    | "page_editor"
    | "verified_organizer"
    | "scholar"
    | "member";
  role_badge: string;
  avatar_preset: string;
  avatar_url: string | null;
  accent_color: string;
  interests: string[];
  updated_at: string;
}

function resolveMemberRole(
  rawRole: unknown
): PublicSangatMember["role"] {
  const roleVal = String(rawRole || "").trim().toLowerCase();
  if (
    roleVal === "founder" ||
    roleVal === "sevadar" ||
    roleVal === "page_editor" ||
    roleVal === "verified_organizer" ||
    roleVal === "scholar" ||
    roleVal === "member"
  ) {
    return roleVal;
  }
  return "member";
}

const ROLE_PRIORITY: Record<PublicSangatMember["role"], number> = {
  founder: 0,
  sevadar: 1,
  page_editor: 2,
  scholar: 3,
  verified_organizer: 4,
  member: 5,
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
      // Only members who chose to appear in the Sangat directory are listed.
      const snap = await db.collection("profiles").where("directory_listed", "==", true).limit(60).get();
      const members: PublicSangatMember[] = [];
      for (const docSnap of snap.docs) {
        const data = (docSnap.data() || {}) as Record<string, unknown>;
        if (data.is_banned === true || data.directory_listed !== true) continue;
        const sp = (data.sangat_profile || {}) as Record<string, unknown>;
        const role = resolveMemberRole(data.role);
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
  const { user: currentUser, isAdmin, isModerator } = await getVerifiedUserWithRole(req);
  // Someone else's profile is shown only if its owner chose to be in the directory.
  const visible = (id: string, data: Record<string, unknown>) =>
    Boolean(currentUser && currentUser.id === id) || isAdmin || isModerator || (data.directory_listed === true && data.is_banned !== true);
  const privateProfile = () =>
    NextResponse.json(
      { ok: false, error: "This member's profile is private." },
      { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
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
        if (!visible(byIdSnap.id, (byIdSnap.data() || {}) as Record<string, unknown>)) return privateProfile();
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
            if (!visible(profSnap.id, (profSnap.data() || {}) as Record<string, unknown>)) return privateProfile();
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
        if (!visible(first.id, (first.data() || {}) as Record<string, unknown>)) return privateProfile();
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
    role: "member",
    avatar_url: null,
    instagram_url: null,
    linkedin_url: null,
    x_url: null,
    substack_url: null,
    website_url: null,
    research_interests: "",
    academic_affiliations: "",
    traditional_education: "",
    languages_scripts: "",
    published_works: [],
    orcid_id: null,
    qualifications: "",
    onboarding_completed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return NextResponse.json(
    { ok: true, profile: shell, isDefaultShell: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

class UsernameTakenError extends Error {
  constructor() {
    super("username_taken");
    this.name = "UsernameTakenError";
  }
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

    const existingRole = existingSnap.exists
      ? resolveMemberRole(existingSnap.data()?.role)
      : "member";

    const record: UserProfileRecord = {
      id: currentUser.id,
      username,
      display_name:
        String(body.display_name || "").trim().slice(0, 80) ||
        currentUser.email?.split("@")[0] ||
        "Sangat Member",
      bio: String(body.bio || "").trim().slice(0, 1000),
      role: existingRole,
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
      research_interests: String(body.research_interests ?? "").trim().slice(0, 500),
      academic_affiliations: String(body.academic_affiliations ?? "").trim().slice(0, 500),
      traditional_education: String(body.traditional_education ?? "").trim().slice(0, 800),
      languages_scripts: String(body.languages_scripts ?? "").trim().slice(0, 300),
      published_works: sanitizePublishedWorks(body.published_works),
      orcid_id: (() => {
        const rawOrcid = String(body.orcid_id || "")
          .trim()
          .replace(/^https?:\/\/orcid\.org\//i, "")
          .toUpperCase();
        return /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(rawOrcid) ? rawOrcid : null;
      })(),
      qualifications: String(body.qualifications ?? "").trim().slice(0, 300),
      onboarding_completed:
        typeof body.onboarding_completed === "boolean"
          ? body.onboarding_completed
          : existingSnap.exists
            ? existingSnap.data()?.onboarding_completed === true
            : false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const { role: _ignoredRole, ...safeOwnerFields } = record;
    void _ignoredRole;

    // Username ownership is claimed atomically: the claim, the release of the
    // previous name and the profile write succeed or fail together, and a name
    // already owned by another account is NEVER re-pointed (username takeover).
    const explicitUsername =
      typeof body.username === "string" && body.username.trim().length > 0;
    let finalUsername = username;
    try {
      await db.runTransaction(async (tx) => {
        let candidate = username;
        let usernameRef = db.collection("usernames").doc(candidate);
        let claim = await tx.get(usernameRef);
        if (claim.exists && claim.data()?.user_id !== currentUser.id) {
          if (explicitUsername) {
            throw new UsernameTakenError();
          }
          // Auto-derived default collided with someone else's name: disambiguate.
          candidate = `${candidate}-${currentUser.id.slice(0, 4).toLowerCase()}`
            .replace(/[^a-z0-9_-]/g, "")
            .slice(0, 40);
          usernameRef = db.collection("usernames").doc(candidate);
          claim = await tx.get(usernameRef);
          if (claim.exists && claim.data()?.user_id !== currentUser.id) {
            throw new UsernameTakenError();
          }
        }
        finalUsername = candidate;

        tx.set(
          profileRef,
          {
            ...safeOwnerFields,
            username: finalUsername,
            ...(existingSnap.exists ? {} : { role: "member" }),
            // Listing in the Sangat directory is the member's choice and off unless they turn it on.
            directory_listed:
              typeof body.directory_listed === "boolean"
                ? body.directory_listed
                : existingSnap.data()?.directory_listed === true,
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

        if (prevUsername && prevUsername !== finalUsername) {
          const prevRef = db.collection("usernames").doc(prevUsername);
          const prevSnap = await tx.get(prevRef);
          // Only release a name this account actually owns.
          if (prevSnap.exists && prevSnap.data()?.user_id === currentUser.id) {
            tx.delete(prevRef);
          }
        }
        tx.set(
          usernameRef,
          {
            username: finalUsername,
            user_id: currentUser.id,
            profile_ref: profileRef,
          },
          { merge: true }
        );
      });
    } catch (txErr) {
      if (txErr instanceof UsernameTakenError) {
        return NextResponse.json(
          {
            ok: false,
            error: "That username is already taken. Please choose another.",
            code: "username_taken",
          },
          { status: 409 }
        );
      }
      throw txErr;
    }
    record.username = finalUsername;
    await invalidatePublicContentCache("directory", "universal_search");

    return NextResponse.json(
      { ok: true, profile: record },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error(
      "[/api/profiles] save failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { ok: false, error: "Failed to save profile. Please try again." },
      { status: 500 }
    );
  }
}

/**
 * Claims or changes ONLY the caller's username. Used by the Profile Studio,
 * which writes the rest of the profile directly. The claim, the release of the
 * previous handle and the profile update happen in one transaction, so a handle
 * owned by someone else can never be taken.
 */
export async function PATCH(req: NextRequest) {
  const { user: currentUser } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  const limit = rateLimit(`profiles:username:${currentUser.id}`, 10, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Please wait a moment." },
      { status: 429 }
    );
  }
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }
  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (typeof body.username !== "string" || !body.username.trim()) {
      return NextResponse.json(
        { ok: false, error: "A username is required." },
        { status: 400 }
      );
    }
    const wanted = sanitizeUsername(body.username, currentUser.id);
    const profileRef = db.collection("profiles").doc(currentUser.id);
    const wantedRef = db.collection("usernames").doc(wanted);
    await db.runTransaction(async (tx) => {
      const [claim, profileSnap] = await Promise.all([
        tx.get(wantedRef),
        tx.get(profileRef),
      ]);
      if (claim.exists && claim.data()?.user_id !== currentUser.id) {
        throw new UsernameTakenError();
      }
      const prev = profileSnap.exists
        ? String(profileSnap.data()?.username || "").toLowerCase()
        : "";
      if (prev && prev !== wanted) {
        const prevRef = db.collection("usernames").doc(prev);
        const prevSnap = await tx.get(prevRef);
        if (prevSnap.exists && prevSnap.data()?.user_id === currentUser.id) {
          tx.delete(prevRef);
        }
      }
      tx.set(wantedRef, {
        username: wanted,
        user_id: currentUser.id,
        profile_ref: profileRef,
      });
      tx.set(
        profileRef,
        { id: currentUser.id, username: wanted, updated_at: Timestamp.now() },
        { merge: true }
      );
    });
    await invalidatePublicContentCache("directory", "universal_search");
    return NextResponse.json({ ok: true, username: wanted });
  } catch (err) {
    if (err instanceof UsernameTakenError) {
      return NextResponse.json(
        {
          ok: false,
          error: "That username is already taken. Please choose another.",
          code: "username_taken",
        },
        { status: 409 }
      );
    }
    console.error(
      "[/api/profiles] username update failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { ok: false, error: "Could not update username. Please try again." },
      { status: 500 }
    );
  }
}
