"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { LEARNING_PATHWAYS } from "@/lib/learning-pathways";

type Scope = "academy" | "pathways" | "khoji";
const PREFIX: Record<Scope, string> = { academy: "gurmukhi:", pathways: "", khoji: "khoji:" };
const topics = LEARNING_PATHWAYS.flatMap(pathway => pathway.lessons.map(item => item.id));

function read(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
}

export function useLearningProgress(scope: Scope) {
  const { user, authReady } = useAuth();
  const uid = user?.id;
  const guestKey = "learnsikhi_learning_guest_v2_" + scope;
  const [snapshot, setSnapshot] = useState<{ uid?: string; ids: string[]; ready: boolean }>({ ids: [], ready: false });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const ids = snapshot.uid === uid ? snapshot.ids : [];
  const ready = authReady && snapshot.uid === uid && snapshot.ready;

  function select(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const prefix = PREFIX[scope];
    return prefix ? value.filter(id => typeof id === "string" && id.startsWith(prefix)).map(id => id.slice(prefix.length))
      : value.filter(id => typeof id === "string" && topics.includes(id));
  }

  async function request(action?: "add" | "remove" | "reset", selected: string[] = [], signal?: AbortSignal) {
    const signedIn = getFirebaseAuth()?.currentUser;
    if (!uid || signedIn?.uid !== uid) throw new Error("Account changed");
    const token = await signedIn.getIdToken();
    if (getFirebaseAuth()?.currentUser?.uid !== uid) throw new Error("Account changed");
    const response = await fetch("/api/workspace", {
      method: action ? "PATCH" : "GET", credentials: "omit", cache: "no-store", signal,
      headers: { Authorization: "Bearer " + token, ...(action ? { "Content-Type": "application/json" } : {}) },
      body: action ? JSON.stringify({ topic_operation: { scope, action,
        topics: selected.map(id => PREFIX[scope] + id) } }) : undefined,
    });
    if (!response.ok || getFirebaseAuth()?.currentUser?.uid !== uid) throw new Error("Progress unavailable");
    return select((await response.json()).workspace?.learning_progress?.completed_topics);
  }

  useEffect(() => {
    if (!authReady) return;
    setBusy(false);
    setNotice("");
    if (!uid) { setSnapshot({ ids: read(guestKey), ready: true }); return; }
    const controller = new AbortController();
    const pendingKey = guestKey + "_pending_" + uid;
    let pending = read(pendingKey);
    const guest = read(guestKey);
    if (guest.length) {
      try {
        pending = [...new Set([...pending, ...guest])];
        localStorage.setItem(pendingKey, JSON.stringify(pending));
        localStorage.removeItem(guestKey);
      } catch { pending = []; }
    }
    void request(pending.length ? "add" : undefined, pending, controller.signal).then(next => {
      if (controller.signal.aborted) return;
      if (pending.length) { try { localStorage.removeItem(pendingKey); } catch {} }
      setSnapshot({ uid, ids: next, ready: true });
    }).catch(() => {
      if (!controller.signal.aborted) setNotice("Could not load progress. Reopen this page to retry.");
    });
    return () => controller.abort();
  // The operation is bound to this authenticated identity and these fixed scope keys.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, guestKey, uid]);

  async function save(next: string[]) {
    if (!ready || busy) return;
    if (!uid) {
      setSnapshot({ ids: next, ready: true });
      try { localStorage.setItem(guestKey, JSON.stringify(next)); } catch {}
      return;
    }
    setBusy(true);
    try {
      const removed = ids.filter(id => !next.includes(id));
      const added = next.filter(id => !ids.includes(id));
      const updated = !next.length ? await request("reset") : added.length ? await request("add", added) : await request("remove", removed);
      if (getFirebaseAuth()?.currentUser?.uid !== uid) return;
      setSnapshot({ uid, ids: updated, ready: true });
      setNotice("Synced to Personal Workspace");
    } catch {
      if (getFirebaseAuth()?.currentUser?.uid === uid) setNotice("Could not save your progress.");
    } finally {
      if (getFirebaseAuth()?.currentUser?.uid === uid) setBusy(false);
    }
  }

  return { ids, save, notice, ready };
}
