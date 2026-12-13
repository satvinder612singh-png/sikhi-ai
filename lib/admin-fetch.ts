"use client";
import { getFirebaseAuth } from "@/lib/firebase/client";

/** Authenticated JSON request for Founder tools. The server enforces every permission. */
export async function adminRequest<T>(path: string, body?: object): Promise<T> {
  const token = await getFirebaseAuth()?.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in as the Founder to use this page.");
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    credentials: "omit",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((result as { error?: string }).error || `Request failed (${response.status}).`);
  return result as T;
}
