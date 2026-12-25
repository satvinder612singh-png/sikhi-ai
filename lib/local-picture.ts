/**
 * Pictures stored by the preview on your own computer have a local address. They are accepted only there: on the
 * server only while it uses the local storage emulator, and in a browser only on a localhost page.
 */
const LOCAL = /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/[^\s"'<>\\]*$/;
export const isLocalPicture = (src: unknown): boolean =>
  typeof src === "string" && src.length < 1000 && LOCAL.test(src) && (typeof window === "undefined" ? Boolean(process.env.FIREBASE_STORAGE_EMULATOR_HOST) : /^(?:127\.0\.0\.1|localhost)$/.test(window.location.hostname));
