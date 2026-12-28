"use client";

import { getFreshAuthHeaders } from "@/lib/admin-command";

export const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : more}`;
export async function api<T>(query: string, init?: { method: "PUT" | "POST"; body: BodyInit; type?: string }): Promise<T> {
  const res = await fetch(`/api/gurus${query ? `?${query}` : ""}`, { cache: "no-store", credentials: "include", method: init?.method ?? "GET", headers: { ...(await getFreshAuthHeaders()), ...(init ? { "Content-Type": init.type ?? "application/json" } : {}) }, body: init?.body });
  const data = (await res.json().catch(() => null)) as ({ ok: boolean; error?: string } & T) | null;
  if (!data?.ok) throw new Error(data?.error ?? "That did not work. Try again.");
  return data;
}
