"use client";

import { useEffect, useRef } from "react";

/**
 * A true device preview. The page is loaded again inside an iframe that really is 390px (phone) or
 * 768px (tablet) wide, so the site's own responsive rules apply, and the Founder's current unsaved
 * working copy is posted into it (same origin only). The frame itself is view-only.
 */
import { DEVICE_FRAME_PARAM, VISITOR_PREVIEW_FRAME_NAME } from "@/lib/visitor-preview";
export { DEVICE_FRAME_PARAM };
export const DEVICE_STATE_MESSAGE = "cms:device-state";

export function DeviceFrame({ device, working }: { device: "tablet" | "mobile"; working: unknown }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const width = device === "mobile" ? 390 : 768;
  const send = () => {
    try { ref.current?.contentWindow?.postMessage({ type: DEVICE_STATE_MESSAGE, working }, window.location.origin); } catch { /* frame not ready */ }
  };
  useEffect(send, [working]); // eslint-disable-line react-hooks/exhaustive-deps
  const url = (() => {
    if (typeof window === "undefined") return "about:blank";
    const u = new URL(window.location.href);
    u.searchParams.set(DEVICE_FRAME_PARAM, "1");
    return u.toString();
  })();
  return (
    <div className="cms-device-overlay fixed left-0 top-0 z-[35] flex items-start justify-center overflow-auto bg-black/55 px-3 pb-20 pt-4" data-cms-device-overlay={device}>
      <div className="flex flex-col items-center gap-2">
        <p className="text-xs font-semibold text-white/80">
          {device === "mobile" ? "Phone · 390 px" : "Tablet · 768 px"} · Visitor view: what a signed-out visitor sees, with your unsaved changes
        </p>
        <iframe
          ref={ref}
          title={`${device === "mobile" ? "Phone" : "Tablet"} preview of this page`}
          name={VISITOR_PREVIEW_FRAME_NAME}
          src={url}
          onLoad={() => { send(); setTimeout(send, 400); setTimeout(send, 1200); }}
          style={{ width: width + 20, maxWidth: "100%", height: "calc(100dvh - 7.5rem)", background: "var(--bg-primary, #fff)" }}
          className="rounded-[1.75rem] border-[10px] border-neutral-900 shadow-2xl"
        />
      </div>
    </div>
  );
}
