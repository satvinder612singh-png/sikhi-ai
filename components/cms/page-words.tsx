"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { BLOCKS, blockKey, LOCKED, pageOf, pictureAddress, pictureKey, prefixOf, squash, wordsKey, wordsProblem } from "@/lib/page-words";
import type { CmsSlotValue } from "@/lib/visual-cms";
import "./page-words.css";

/** The page’s own words and pictures, kept while a change is shown in their place. */
const words = new WeakMap<Text, string>(), pictures = new WeakMap<HTMLImageElement, { src: string; srcset: string | null; alt: string }>();
export const originalWords = (node: Text) => words.get(node) ?? node.nodeValue ?? "";
export const originalPicture = (img: HTMLImageElement) => pictures.get(img)?.src ?? img.getAttribute("src") ?? "";
/** Header and footer are the same on every page, so their words are changed once for the whole site. */
export const areaOf = (el: Element, path: string) => (el.closest("[data-site-part]") ? "site" : pageOf(path));
export const blockText = (el: Element) => { const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let out = ""; while (walk.nextNode()) out += ` ${originalWords(walk.currentNode as Text)}`; return squash(out); };

export function editableText(node: Text): { ok: true } | { ok: false; reason: string } {
  const el = node.parentElement;
  if (!el || el.closest(LOCKED)) return { ok: false, reason: "locked" };
  const punjabi = document.documentElement.lang === "pa", marked = Boolean(el.closest('body [lang="pa"]'));
  const problem = wordsProblem(originalWords(node), punjabi, marked);
  return problem ? { ok: false, reason: problem } : { ok: true };
}

/** Shows the Founder's changes to a page's own words, links and pictures. Does nothing on pages without any. */
export function PageWords() {
  const { activeSlots, editMode } = useVisualCms(), path = usePathname() || "/", router = useRouter();
  const mine = useMemo(() => {
    const page = prefixOf(pageOf(path)), site = prefixOf("site"), found = Object.entries(activeSlots).filter(([k]) => k.startsWith(page) || k.startsWith(site));
    return { slots: new Map<string, CmsSlotValue>(found), key: JSON.stringify(found.map(([k, v]) => [k, v.text, v.href, v.imageUrl, v.hidden])) };
    // Only a real difference should run the page through again.
  }, [activeSlots, path]);

  useEffect(() => {
    const { slots } = mine;
    if (!slots.size) return;
    const blocks = [...slots.keys()].some((k) => /^auto\.[^.]+\.b/.test(k)), changed = new Set<Text>(), swapped = new Set<HTMLImageElement>(), marked = new Set<Element>();
    const text = (node: Text) => {
      const shown = node.nodeValue ?? "", before = words.get(node);
      // React wrote something new here: that is now the original.
      if (before !== undefined && shown !== before && !changed.has(node)) words.delete(node);
      const original = originalWords(node), el = node.parentElement;
      if (!el || !editableText(node).ok) return;
      const slot = slots.get(wordsKey(areaOf(el, path), original));
      if (!slot) return;
      if (slot.text) { const next = `${/^\s*/.exec(original)![0]}${slot.text}${/\s*$/.exec(original)![0]}`; if (shown !== next) { words.set(node, original); changed.add(node); node.nodeValue = next; } }
      const link = slot.href ? el.closest("a") : null;
      if (link && link.dataset.cmsHref !== slot.href) { link.dataset.cmsWas ??= link.getAttribute("href") ?? ""; link.dataset.cmsHref = slot.href!; link.setAttribute("href", slot.href!); marked.add(link); }
    };
    const picture = (img: HTMLImageElement) => {
      if (img.closest("[data-cms-locked],[data-cms-ui],[data-edit-record]")) return;
      const now = img.getAttribute("src") ?? "", before = pictures.get(img), original = before && swapped.has(img) ? before.src : now, slot = slots.get(pictureKey(areaOf(img, path), pictureAddress(original, location.origin)));
      if (!slot?.imageUrl || now === slot.imageUrl) return;
      if (!swapped.has(img)) pictures.set(img, { src: now, srcset: img.getAttribute("srcset"), alt: img.alt });
      swapped.add(img); img.removeAttribute("srcset"); img.src = slot.imageUrl; if (slot.text) img.alt = slot.text;
    };
    const block = (el: Element) => { if (el.closest("[data-cms-ui]")) return; const slot = slots.get(blockKey(areaOf(el, path), el.tagName, blockText(el))); if (slot?.hidden) { el.setAttribute("data-cms-hidden", ""); marked.add(el); } };
    const run = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) return text(root as Text);
      if (!(root instanceof Element)) return;
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes: Text[] = []; while (walk.nextNode()) nodes.push(walk.currentNode as Text);
      nodes.forEach(text);
      [...(root instanceof HTMLImageElement ? [root] : []), ...root.querySelectorAll("img")].forEach(picture);
      if (blocks) [...(root.matches(BLOCKS) ? [root] : []), ...root.querySelectorAll(BLOCKS)].forEach(block);
    };
    let frame = 0; const waiting = new Set<Node>();
    const watch = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") { if (changed.has(m.target as Text) && m.target.nodeValue !== null) { const slot = slots.get(wordsKey(areaOf((m.target as Text).parentElement ?? document.body, path), originalWords(m.target as Text))); if (slot?.text && squash(m.target.nodeValue) !== squash(slot.text)) { changed.delete(m.target as Text); words.delete(m.target as Text); } } waiting.add(m.target); }
        else if (m.type === "attributes") waiting.add(m.target);
        else m.addedNodes.forEach((n) => waiting.add(n));
      }
      if (waiting.size && !frame) frame = requestAnimationFrame(() => { frame = 0; const now = [...waiting]; waiting.clear(); now.forEach((n) => n.isConnected && run(n)); });
    });
    // After the page has settled, so nothing is changed while React is still taking over the served page.
    const start = requestAnimationFrame(() => { run(document.body); watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["src"] }); });
    return () => {
      cancelAnimationFrame(start); cancelAnimationFrame(frame); watch.disconnect();
      changed.forEach((n) => { const was = words.get(n); if (was !== undefined) n.nodeValue = was; words.delete(n); });
      swapped.forEach((img) => { const was = pictures.get(img); if (was) { img.src = was.src; if (was.srcset) img.setAttribute("srcset", was.srcset); img.alt = was.alt; } pictures.delete(img); });
      marked.forEach((el) => { el.removeAttribute("data-cms-hidden"); if (el instanceof HTMLAnchorElement && el.dataset.cmsWas !== undefined) { el.setAttribute("href", el.dataset.cmsWas); delete el.dataset.cmsWas; delete el.dataset.cmsHref; } });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine.key, path, editMode]);

  // A changed link is followed to its new address, also where the page would have opened the old one itself.
  useEffect(() => {
    if (editMode) return;
    const go = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[data-cms-href]") as HTMLAnchorElement | null, to = link?.dataset.cmsHref;
      if (!to || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link!.target === "_blank") return;
      e.preventDefault(); e.stopPropagation();
      if (to.startsWith("/")) router.push(to); else window.location.assign(to);
    };
    document.addEventListener("click", go, true);
    return () => document.removeEventListener("click", go, true);
  }, [editMode, router]);
  return null;
}
