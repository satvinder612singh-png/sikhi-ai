/**
 * Editing the words, links and pictures of any page, without each one having to be prepared for it. A change is kept
 * with a fingerprint of the original, so it applies wherever that original appears on that page, and never to anything
 * else: if the original changes later, the new original is shown and the old change is simply not used.
 */
const GURMUKHI = /[\u0A00-\u0A7F]/;
/** Never edited here: Gurbani, members' words, forms, code, entries with their own form, and the editor itself. */
export const LOCKED = '[data-cms-locked],[data-cms-ui],[data-edit-record],.cms-editable-slot,[contenteditable]:not([contenteditable="false"]),.ProseMirror,script,style,noscript,textarea,input,select,option,code,pre,svg,time,[aria-hidden="true"],.sr-only';
/** What “Hide” can hide. */
export const BLOCKS = "li,article,figure,blockquote,p,h1,h2,h3,h4,h5,h6,dt,dd,a,section,[data-cms-card]";

export const squash = (text: string) => text.replace(/\s+/g, " ").trim();
export function fingerprint(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** One name for each kind of page. Every article shares one, so the words around the articles are edited once. */
export const pageOf = (path: string): string => path.split("/").filter(Boolean)[0]?.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "home";
export const prefixOf = (page: string) => `auto.${page}.`;
export const wordsKey = (page: string, text: string) => `${prefixOf(page)}t${fingerprint(squash(text))}`;
export const blockKey = (page: string, tag: string, text: string) => `${prefixOf(page)}b${tag.toLowerCase()}-${fingerprint(squash(text))}`;
export const pictureKey = (page: string, address: string) => `${prefixOf(page)}i${fingerprint(address)}`;

/** Why some words cannot be edited here, or null when they can. */
export function wordsProblem(text: string, punjabiPage: boolean, markedPunjabi: boolean): string | null {
  const words = squash(text);
  if ((words.match(/\p{L}/gu) ?? []).length < 2) return "small";
  if (words.length > 1900) return "long";
  if (/[॥।]/.test(words) || (GURMUKHI.test(words) && (!punjabiPage || markedPunjabi))) return "gurmukhi";
  return null;
}
/** The address a picture was given in the page, before any resizing service or access token. */
export function pictureAddress(src: string, origin: string): string {
  try {
    let at = new URL(src, origin);
    if (at.pathname === "/_next/image") at = new URL(at.searchParams.get("url") ?? "", origin);
    return (at.origin === new URL(origin).origin ? "" : at.origin) + at.pathname;
  } catch { return ""; }
}
