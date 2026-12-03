import crypto from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { canManageKirtan, KirtanActionError } from "@/lib/kirtan-management";
import { EXT_TO_MIME, getKirtanStorageBucket, KIRTAN_MAX_FILE_BYTES } from "@/lib/kirtan-storage";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
const CHUNK_BYTES = 8 * 1024 * 1024;
const SESSION_MS = 60 * 60_000;

async function authorize(req: Request) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user || !canManageKirtan(auth)) {
    throw new KirtanActionError("Verified Kirtan management access required.", auth.user ? 403 : 401);
  }
  const { db } = getSafeAdminDb();
  if (!db) throw new KirtanActionError("Upload staging is unavailable.", 503);
  return { db, uid: auth.user.id };
}

function fail(error: unknown) {
  if (error instanceof KirtanActionError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  }
  // Do not expose Admin Storage references or upstream credentials.
  console.error("Kirtan staging request failed", error);
  return NextResponse.json({ ok: false, error: "The upload could not be staged. Retry this upload." }, { status: 503 });
}

export async function POST(req: Request) {
  try {
    const { db, uid } = await authorize(req);
    if (!rateLimit(`kirtan_staging_sessions:${uid}`, 25, 60_000).ok) {
      throw new KirtanActionError("Too many uploads. Try again shortly.", 429);
    }
    const body = await req.json().catch(() => null);
    const fileName = typeof body?.file_name === "string" ? body.file_name.trim() : "";
    const extension = fileName.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || "";
    const contentType = Object.hasOwn(EXT_TO_MIME, extension) ? EXT_TO_MIME[extension] : undefined;
    const size = body?.size;
    if (!contentType || !Number.isInteger(size) || size < 1 || size > KIRTAN_MAX_FILE_BYTES) {
      throw new KirtanActionError("Choose a supported audio file no larger than 80 MiB.", 400);
    }

    const id = crypto.randomUUID();
    const path = `kirtan-staging/${uid}/${id}.${extension}`;
    await db.collection("kirtan_upload_sessions").doc(id).create({
      owner_uid: uid, path, size, content_type: contentType,
      expires_at: Timestamp.fromMillis(Date.now() + SESSION_MS),
    });
    return NextResponse.json({ id, chunkBytes: CHUNK_BYTES }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}

async function readSession(req: NextRequest) {
  const { db, uid } = await authorize(req);
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new KirtanActionError("Invalid staging session.", 400);
  const sessionRef = db.collection("kirtan_upload_sessions").doc(id);
  const session = (await sessionRef.get()).data();
  if (!session || session.owner_uid !== uid || session.expires_at.toMillis() <= Date.now()) {
    throw new KirtanActionError("Upload session was not found or has expired.", 404);
  }
  return { sessionRef, session, uid };
}

function isAlreadyStored(error: unknown) {
  return (error as { code?: number })?.code === 412;
}

export async function PUT(req: NextRequest) {
  try {
    const { session, uid } = await readSession(req);
    if (!rateLimit(`kirtan_staging_chunks:${uid}`, 160, 60_000).ok) {
      throw new KirtanActionError("Uploads are being sent too quickly. Try again shortly.", 429);
    }
    const rawIndex = req.nextUrl.searchParams.get("chunk");
    const index = Number(rawIndex);
    const length = Math.min(CHUNK_BYTES, session.size - CHUNK_BYTES * index);
    if (rawIndex === null || !Number.isInteger(index) || index < 0 || length <= 0 || session.completed_at) {
      throw new KirtanActionError("Invalid upload chunk.", 400);
    }
    // Bound the bytes we read regardless of client-supplied headers.
    if (!req.body) throw new KirtanActionError("Missing upload bytes.", 400);
    const reader = req.body.getReader();
    const bytes = Buffer.alloc(length);
    let received = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        if (received + part.value.length > length) {
          await reader.cancel();
          throw new KirtanActionError("Upload chunk exceeds the requested size.", 413);
        }
        bytes.set(part.value, received);
        received += part.value.length;
      }
    } finally {
      reader.releaseLock();
    }
    if (received !== length) throw new KirtanActionError("Upload chunk size did not match.", 400);

    const chunk = getKirtanStorageBucket().file(`${session.path}.part-${index}`);
    const digest = crypto.createHash("sha256").update(bytes).digest("hex");
    try {
      await chunk.save(bytes, {
        resumable: false,
        metadata: { cacheControl: "no-store", metadata: { sha256: digest } },
        preconditionOpts: { ifGenerationMatch: 0 },
      });
    } catch (error) {
      if (!isAlreadyStored(error)) throw error;
      const [metadata] = await chunk.getMetadata();
      if (metadata.metadata?.sha256 !== digest) {
        throw new KirtanActionError("This upload chunk already contains different bytes.", 409);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { sessionRef, session, uid } = await readSession(req);
    const bucket = getKirtanStorageBucket();
    const staged = bucket.file(session.path);
    if (session.completed_at || (await staged.exists())[0]) {
      return NextResponse.json({ staging_path: session.path });
    }
    const count = Math.ceil(session.size / CHUNK_BYTES);
    const chunks = Array.from({ length: count }, (_, index) => bucket.file(`${session.path}.part-${index}`));
    const metadata = await Promise.all(chunks.map((chunk) => chunk.getMetadata().catch(() => null)));
    const expectedSize = (index: number) => Math.min(CHUNK_BYTES, session.size - index * CHUNK_BYTES);
    if (metadata.some((entry, index) => Number(entry?.[0].size) !== expectedSize(index))) {
      throw new KirtanActionError("Some upload chunks are missing. Retry this upload.", 409);
    }

    async function* readStagedChunks() {
      for (const chunk of chunks) yield* chunk.createReadStream();
    }
    try {
      await pipeline(Readable.from(readStagedChunks()), staged.createWriteStream({
        resumable: false,
        metadata: {
          cacheControl: "no-store",
          contentType: session.content_type,
          metadata: { ownerUid: uid },
        },
        preconditionOpts: { ifGenerationMatch: 0 },
      }));
    } catch (error) {
      if (!isAlreadyStored(error)) throw error;
    }

    await sessionRef.update({ completed_at: Timestamp.now() });
    await Promise.allSettled(chunks.map((chunk) => chunk.delete({ ignoreNotFound: true })));
    return NextResponse.json({ staging_path: session.path });
  } catch (error) {
    return fail(error);
  }
}
