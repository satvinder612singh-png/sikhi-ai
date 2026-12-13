/**
 * Keeps a Founder's editing session across page changes and reloads in THIS browser tab (sessionStorage only).
 * Undo/redo history is kept too, but only when it is safe: the history is restored only if the saved draft/published
 * state it was recorded against is unchanged. If someone saved or published in the meantime, the unsaved working
 * copy is still restored (conflicts are caught on save by expectedVersion) but the old history is dropped, because
 * stepping back through it could silently undo the other person's change.
 */
import { canonicalJson } from "@/lib/cms-modes";

export const CMS_EDIT_FLAG_KEY = "learnsikhi_cms_editing_v1";
export const CMS_UNSAVED_KEY = "learnsikhi_cms_unsaved_v1";
export const MAX_PERSISTED_HISTORY = 30;

/** True when this tab is in an editing session that will resume on load. */
export function isCmsEditSessionActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(CMS_EDIT_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

/** Short, stable fingerprint of a state (key order ignored). FNV-1a over canonical JSON. */
export function fingerprintState(state: unknown): string {
  const s = canonicalJson(state);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ":" + s.length.toString(36);
}

/**
 * What the working copy was built on: the live version and draft this tab loaded (sent with every save) and the
 * content itself (needed to put the changes on top of a newer version without undoing anyone else's work).
 */
export interface EditSessionBase<T> {
  version: number;
  revisionId: string;
  draftRevision: string | null;
  baseRevisionId: string;
  snapshot: T;
}

export interface PersistedEditSession<T> {
  v: 2;
  base: string;
  working: T;
  past: T[];
  future: T[];
  session?: EditSessionBase<T>;
}

export function encodeEditSession<T>(base: string, working: T, past: T[], future: T[], session?: EditSessionBase<T> | null): string {
  const persisted: PersistedEditSession<T> = {
    v: 2,
    base,
    working,
    past: past.slice(-MAX_PERSISTED_HISTORY),
    future: future.slice(0, MAX_PERSISTED_HISTORY),
    ...(session ? { session } : {}),
  };
  return JSON.stringify(persisted);
}

export interface RestoredEditSession<T> {
  working: T;
  past: T[];
  future: T[];
  /** false when history existed but was dropped because the underlying state changed. */
  historyKept: boolean;
  /** What the stored working copy was built on (absent for sessions stored before Fix Pack 3). */
  session: EditSessionBase<T> | null;
}

/**
 * Reads a stored session. `isSnapshot` validates a working copy. `currentBase` is the fingerprint of the state just
 * loaded from the server. Older stored format (a bare working copy) is still accepted, without history.
 */
export function decodeEditSession<T>(
  raw: string | null,
  currentBase: string,
  isSnapshot: (v: unknown) => v is T
): RestoredEditSession<T> | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (isSnapshot(parsed)) return { working: parsed, past: [], future: [], historyKept: true, session: null };
  const s = parsed as Partial<PersistedEditSession<unknown>> | null;
  if (!s || s.v !== 2 || !isSnapshot(s.working)) return null;
  const past = Array.isArray(s.past) ? s.past.filter(isSnapshot) : [];
  const future = Array.isArray(s.future) ? s.future.filter(isSnapshot) : [];
  const sb = s.session as Partial<EditSessionBase<unknown>> | undefined;
  const session: EditSessionBase<T> | null =
    sb && typeof sb.version === "number" && typeof sb.revisionId === "string" && typeof sb.baseRevisionId === "string" &&
    (typeof sb.draftRevision === "string" || sb.draftRevision === null) && isSnapshot(sb.snapshot)
      ? { version: sb.version, revisionId: sb.revisionId, draftRevision: sb.draftRevision, baseRevisionId: sb.baseRevisionId, snapshot: sb.snapshot }
      : null;
  if (s.base !== currentBase) {
    return { working: s.working, past: [], future: [], historyKept: past.length + future.length === 0, session };
  }
  return { working: s.working, past, future, historyKept: true, session };
}
