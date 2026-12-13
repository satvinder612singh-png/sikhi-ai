export type ClaimHandleResult = { ok: true } | { ok: false; message: string };

/**
 * Asks the server to claim a handle for the signed-in member. The caller must
 * not save the handle anywhere (including local storage) unless this returns ok.
 */
export async function claimHandle(
  handle: string,
  fetchImpl: typeof fetch = fetch
): Promise<ClaimHandleResult> {
  try {
    const res = await fetchImpl("/api/profiles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: handle }),
    });
    if (res.status === 409) {
      return { ok: false, message: "That handle is already taken. Please choose another." };
    }
    if (!res.ok) {
      return { ok: false, message: "Could not confirm your handle right now. Nothing was saved. Please try again." };
    }
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not reach the server to confirm your handle. Nothing was saved. Please try again." };
  }
}
