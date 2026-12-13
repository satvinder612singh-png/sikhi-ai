import { describe, expect, it, vi } from "vitest";
import { claimHandle } from "@/lib/claim-handle";

const resp = (status: number) => ({ ok: status >= 200 && status < 300, status }) as Response;

describe("claimHandle — a rejected handle is never treated as saved", () => {
  it("accepts only a 2xx response", async () => {
    expect(await claimHandle("ok", vi.fn().mockResolvedValue(resp(200)))).toEqual({ ok: true });
  });
  it("409 reports the handle as taken", async () => {
    const r = await claimHandle("khalsa", vi.fn().mockResolvedValue(resp(409)));
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.message).toMatch(/already taken/);
  });
  it.each([401, 429, 500])("status %i is a failure, not a silent success", async (code) => {
    expect((await claimHandle("x", vi.fn().mockResolvedValue(resp(code)))).ok).toBe(false);
  });
  it("network errors are failures", async () => {
    expect((await claimHandle("x", vi.fn().mockRejectedValue(new Error("offline")))).ok).toBe(false);
  });
});
