import { NextResponse } from "next/server";
import { AutomationError } from "@/lib/automation-input";

export async function automationJson(req: Request): Promise<unknown> {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new AutomationError("Use application/json.", 415);
  }
  const limit = 64 * 1024;
  if (Number(req.headers.get("content-length")) > limit || !req.body) throw new AutomationError("Request exceeds 64 KiB.", 413);
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new AutomationError("Request exceeds 64 KiB.", 413);
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof AutomationError) throw error;
    throw new AutomationError("Invalid JSON request.");
  } finally {
    reader.releaseLock();
  }
}

export function automationResponse(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function automationFailure(error: unknown) {
  if (error instanceof AutomationError) return automationResponse({ error: error.message }, error.status);
  console.error("Automation Centre request failed", (error as { code?: unknown })?.code ?? "unexpected");
  return automationResponse({ error: "Automation Centre is temporarily unavailable." }, 503);
}
