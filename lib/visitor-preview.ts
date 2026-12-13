/**
 * Device previews (phone / tablet) load the site again inside an iframe. That frame shares the Founder's sign-in
 * cookie, but it must show exactly what an ordinary signed-out visitor sees (plus the Founder's unsaved draft).
 *
 * - The frame is recognised by its window name (kept across navigation, redirects and full reloads inside the frame),
 *   by the ?cms-device=1 marker on its first address, and by being inside any frame at all (the site never frames
 *   its own pages for anything else).
 * - On the server, every document request made inside a frame carries the browser's own "Sec-Fetch-Dest: iframe"
 *   header (on navigations, redirects and reloads alike; page scripts cannot set it), and every fetch from the frame
 *   carries the visitor-preview header below. Either one makes the request count as signed out.
 * - In the frame every component is told "signed out", and every same-origin request carries the visitor-preview
 *   header and no Authorization header. The server's identity check treats that header as signed out, so pages and
 *   APIs answer as they would for a visitor (hidden pages are a real 404).
 * - The header can only REMOVE access, never add it, so it cannot weaken any server-side permission. Nothing signs
 *   anyone out: the Founder's real session in the parent window is untouched.
 */
export const DEVICE_FRAME_PARAM = "cms-device";
export const VISITOR_PREVIEW_FRAME_NAME = "learnsikhi-visitor-preview";
export const VISITOR_PREVIEW_HEADER = "x-learnsikhi-visitor-preview";

export function isVisitorPreviewFrame(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.name === VISITOR_PREVIEW_FRAME_NAME) return true;
    if (new URLSearchParams(window.location.search).get(DEVICE_FRAME_PARAM) === "1") return true;
    return window.self !== window.top;
  } catch {
    return false;
  }
}

/** Server side: true when a request comes from a visitor preview frame (then it is answered as signed out). */
export function isVisitorPreviewRequest(headers: { get(name: string): string | null } | null | undefined): boolean {
  try {
    if (!headers) return false;
    if (headers.get(VISITOR_PREVIEW_HEADER) === "1") return true;
    // Set by the browser on every document request inside a frame (navigation, redirect, reload).
    return (headers.get("sec-fetch-dest") || "").toLowerCase() === "iframe";
  } catch {
    return false;
  }
}

let installed = false;
/** In the preview frame only: mark every same-origin request as a visitor request and drop credentials headers. */
export function installVisitorPreviewFetch(): void {
  if (installed || typeof window === "undefined" || !isVisitorPreviewFrame()) return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
      if (url.origin !== window.location.origin) return original(input, init);
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      headers.set(VISITOR_PREVIEW_HEADER, "1");
      headers.delete("authorization");
      if (input instanceof Request) return original(new Request(input, { ...init, headers }));
      return original(input, { ...init, headers });
    } catch {
      return original(input, init);
    }
  };
}
