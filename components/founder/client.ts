"use client";

import { getFreshAuthHeaders } from "@/lib/admin-command";

export class FounderError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown> = {}) { super(message); }
}
/** Calls a Founder endpoint. The server decides who may use it; this only sends the sign-in token. */
export async function founder<T>(path: string, { method = "GET", body, signal }: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/founder/${path}`, { method, signal, cache: "no-store", headers: { ...(await getFreshAuthHeaders()), ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new FounderError("The site could not be reached. Check your connection.", 0);
  }
  const data = (await res.json().catch(() => null)) as (Record<string, unknown> & { ok?: boolean; error?: string }) | null;
  if (!res.ok || !data?.ok) throw new FounderError(data?.error || "That did not work. Try again.", res.status, data ?? {});
  return data as T;
}
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "That did not work. Try again.");

/** Stores a picture for the website and returns its address. */
export async function uploadPicture(file: File, folder = "articles", recordId = "picture"): Promise<string> {
  if (file.size > 10 * 1024 * 1024) throw new Error("The picture is larger than 10 MB. Choose a smaller one.");
  const form = new FormData();
  form.set("file", file); form.set("folder", folder); form.set("recordId", recordId);
  const res = await fetch("/api/upload-image", { method: "POST", headers: await getFreshAuthHeaders(), body: form });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.publicUrl) throw new Error(data?.error || "The picture was not added. Try again.");
  return data.publicUrl as string;
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }), time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
/** “14:05” today, “3 Dec 2026” before that. */
export function when(iso: string | null | undefined, withTime = false): string {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return "";
  const today = at.toDateString() === new Date().toDateString();
  return today ? `Today, ${time.format(at)}` : withTime ? `${day.format(at)}, ${time.format(at)}` : day.format(at);
}
