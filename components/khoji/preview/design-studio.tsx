"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Monitor, Redo2, RotateCcw, Smartphone, Tablet, Undo2, Upload } from "lucide-react";
import { DESIGN_MESSAGE, useKhojiDesign } from "@/components/khoji/preview/design-context";
import { applyLook, cleanSettings, color, contrast, DEFAULT_SETTINGS, defaultOf, GROUPS, LOOKS, num, SETTINGS, text, type DesignPreset, type DesignSettings, type DesignState, type GroupId, type SettingDef, type SettingValue, type ThemeSide } from "@/lib/khoji-design/settings";

const DEVICES = [{ id: "desktop", label: "Desktop", width: 1360, height: 860, icon: Monitor }, { id: "tablet", label: "Tablet", width: 820, height: 1100, icon: Tablet }, { id: "mobile", label: "Phone", width: 390, height: 800, icon: Smartphone }] as const;
const PAGES = [{ href: "/khoji-preview/map", label: "Knowledge Map" }, { href: "/khoji-preview/atlas", label: "World Atlas" }, { href: "/khoji-preview/library", label: "Library" }, { href: "/khoji-preview/parallel", label: "Parallel History" }, { href: "/khoji-preview/timeline", label: "Timeline" }, { href: "/khoji-preview/economics", label: "Economics" }];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const DRAFT_KEY = "khoji-design-draft";

export function DesignStudio({ sampleChapter }: { sampleChapter: string | null }) {
  const { state: loaded, side: siteSide } = useKhojiDesign();
  const [saved, setSaved] = useState<DesignState>(loaded), [past, setPast] = useState<DesignSettings[]>([]), [now, setNow] = useState<DesignSettings>(loaded.settings), [future, setFuture] = useState<DesignSettings[]>([]);
  const [group, setGroup] = useState<GroupId>("general"), [device, setDevice] = useState<(typeof DEVICES)[number]["id"]>("desktop"), [side, setSide] = useState<ThemeSide>(siteSide), [name, setName] = useState(""), [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState<string | null>(null);
  const chapter = sampleChapter ? `/khoji-preview/research/${sampleChapter}` : "/khoji-preview/library", pages = [...PAGES, ...(sampleChapter ? [{ href: chapter, label: "A chapter" }] : [])], [page, setPage] = useState("/khoji-preview/map");
  const last = useRef<{ key: string; at: number }>({ key: "", at: 0 }), frame = useRef<HTMLIFrameElement>(null), box = useRef<HTMLDivElement>(null), picker = useRef<HTMLInputElement>(null), [scale, setScale] = useState(0.5);
  const dirty = !same(now, saved.settings);

  useEffect(() => { try { const d = sessionStorage.getItem(DRAFT_KEY); if (d) { const s = cleanSettings(JSON.parse(d)); if (!same(s, loaded.settings)) { setPast([loaded.settings]); setNow(s); setMessage({ text: "Your unsaved changes from earlier are back." }); } } } catch { /* nothing kept */ } }, [loaded.settings]);
  useEffect(() => { try { if (dirty) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(now)); else sessionStorage.removeItem(DRAFT_KEY); } catch { /* private window */ } }, [now, dirty]);
  useEffect(() => { if (!dirty) return; const warn = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [dirty]);

  const send = useCallback(() => frame.current?.contentWindow?.postMessage({ type: DESIGN_MESSAGE, settings: now, side }, window.location.origin), [now, side]);
  useEffect(() => { send(); const on = (e: MessageEvent) => { if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && e.data?.type === `${DESIGN_MESSAGE}-ready`) send(); }; window.addEventListener("message", on); return () => window.removeEventListener("message", on); }, [send]);
  const d = DEVICES.find((x) => x.id === device)!;
  useEffect(() => { const el = box.current; if (!el) return; const fit = () => setScale(Math.min(1, el.clientWidth / d.width)); const o = new ResizeObserver(fit); o.observe(el); fit(); return () => o.disconnect(); }, [d.width]);

  /** One drag of a slider is one step back, however many values it passed through. */
  const put = useCallback((next: DesignSettings, key: string) => {
    const t = Date.now(), joined = last.current.key === key && t - last.current.at < 900;
    last.current = { key, at: t };
    setPast((p) => (joined ? p : [...p.slice(-99), now])); setFuture([]); setNow(next); setMessage(null);
  }, [now]);
  const set = (key: string, value: SettingValue) => put({ ...now, [key]: value }, key);
  const undo = useCallback(() => { if (!past.length) return; last.current.key = ""; setFuture((f) => [now, ...f]); setNow(past[past.length - 1]); setPast((p) => p.slice(0, -1)); }, [past, now]);
  const redo = useCallback(() => { if (!future.length) return; last.current.key = ""; setPast((p) => [...p, now]); setNow(future[0]); setFuture((f) => f.slice(1)); }, [future, now]);
  useEffect(() => { const on = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches?.("input[type=text], textarea")) return; if (e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); } else if (e.key === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); redo(); } }; window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); }, [undo, redo]);

  const store = async (next: Partial<DesignState>, text: string) => {
    setBusy(true);
    try { const r = await fetch("/api/khoji/design", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...saved, ...next }) }), j = await r.json(); if (!j.ok) throw new Error(j.error); setSaved(j.design); setMessage({ text }); }
    catch (e) { setMessage({ text: (e as Error).message || "This was not saved. Check that the preview is still running.", bad: true }); } finally { setBusy(false); }
  };
  const keepPreset = () => { const n = name.trim(); if (!n) return; const old = saved.presets.find((p) => p.name.toLowerCase() === n.toLowerCase()), p: DesignPreset = { id: old?.id ?? `preset-${Date.now().toString(36)}`, name: n, settings: now, savedAt: new Date().toISOString() }; void store({ presets: [...saved.presets.filter((x) => x.id !== p.id), p] }, old ? `“${n}” updated.` : `“${n}” saved as a preset.`); setName(""); };
  const download = () => { const url = URL.createObjectURL(new Blob([JSON.stringify({ kind: "khoji-design", version: 1, settings: now, presets: saved.presets }, null, 1)], { type: "application/json" })), a = document.createElement("a"); a.href = url; a.download = "khoji-design.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const load = async (f?: File) => { if (!f) return; try { const j = JSON.parse(await f.text()); if (j?.kind !== "khoji-design") throw new Error(); put(cleanSettings(j.settings), "import"); setMessage({ text: "Design loaded. Look at it, then save it if you like it." }); } catch { setMessage({ text: "This is not a Khoji design file.", bad: true }); } if (picker.current) picker.current.value = ""; };
  const defs = useMemo(() => SETTINGS.filter((s) => s.group === group), [group]);
  const weak = contrast(color(now, "ink", side), color(now, "bg", side)) < 4.5 || contrast(color(now, "ink", side), color(now, "surface", side)) < 4.5;

  return (
    <div className="ks-page ks-design">
      <div className="ks-title"><h1>Design Studio</h1><p>Change how Khoji looks and see it at once. Your design is kept with your private research and is never published by itself.</p></div>
      <div className="ks-designbar">
        <button type="button" className="ks-icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 /></button><button type="button" className="ks-icon" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!future.length} onClick={redo}><Redo2 /></button>
        <button type="button" className="ks-button ks-primary" disabled={busy || !dirty} onClick={() => store({ settings: now }, "Saved. The private preview now looks like this.")}>{dirty ? "Save design" : "Saved"}</button>
        <button type="button" className="ks-button" onClick={download}><Download />Export</button><button type="button" className="ks-button" onClick={() => picker.current?.click()}><Upload />Import</button><input ref={picker} type="file" accept="application/json,.json" hidden onChange={(e) => load(e.target.files?.[0])} />
        <button type="button" className="ks-button" disabled={same(now, DEFAULT_SETTINGS)} onClick={() => { put({ ...DEFAULT_SETTINGS }, "all"); setMessage({ text: "This is the original design. Save to keep it, or undo." }); }}><RotateCcw />Original design</button>
        {message && <p role="status" className={message.bad ? "ks-warning" : "ks-meta"}>{message.text}</p>}
      </div>
      <section className="ks-looks" aria-label="Ready-made looks"><h2>Start from a look</h2>
        <ul>{LOOKS.map((l) => { const all = applyLook(l), on = same(cleanSettings(now), all); return <li key={l.id}><button type="button" aria-pressed={on} onClick={() => { put(all, `look-${l.id}`); setSide(text(all, "theme") === "dark" ? "dark" : "light"); setMessage({ text: `Showing “${l.name}”. Change anything you like, then save.` }); }}><LookCard settings={all} /><strong>{l.name}</strong><small>{l.help}</small></button></li>; })}</ul>
      </section>
      <div className="ks-designgrid">
        <div className="ks-controls">
          <div role="tablist" aria-label="Part of the design" className="ks-tabs">{GROUPS.map((g) => <button key={g.id} type="button" role="tab" aria-selected={group === g.id} onClick={() => { setGroup(g.id); if (g.id === "graph") setPage("/khoji-preview/map"); if (g.id === "atlas") setPage("/khoji-preview/atlas"); if (g.id === "library") setPage(chapter); }}>{g.label}</button>)}</div>
          {weak && <p className="ks-warning">The text and background are close in tone in the {side} version, so it may be hard to read.</p>}
          <ul>{defs.map((s) => <Control key={s.key} def={s} value={now[s.key]} side={side} onChange={(v) => set(s.key, v)} />)}</ul>
          <section className="ks-presets"><h2>Presets</h2>
            <div className="ks-presetnew"><input type="text" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") keepPreset(); }} placeholder="Name this design" aria-label="Name this design" maxLength={60} /><button type="button" className="ks-button" disabled={!name.trim() || busy} onClick={keepPreset}>Save preset</button></div>
            {saved.presets.length ? <ul>{saved.presets.map((p) => <li key={p.id}><button type="button" className="ks-textbutton" onClick={() => { put(cleanSettings(p.settings), "preset"); setMessage({ text: `Showing “${p.name}”. Save design to use it.` }); }}>{p.name}</button><button type="button" className="ks-textbutton" onClick={() => { if (confirm === p.id) { void store({ presets: saved.presets.filter((x) => x.id !== p.id) }, `“${p.name}” deleted.`); setConfirm(null); } else setConfirm(p.id); }}>{confirm === p.id ? "Press again to delete" : "Delete"}</button></li>)}</ul> : <p className="ks-meta">None yet.</p>}
          </section>
        </div>
        <div className="ks-devicearea">
          <div className="ks-devicebar">
            <div role="group" aria-label="Screen size" className="ks-tabs">{DEVICES.map((x) => <button key={x.id} type="button" aria-pressed={device === x.id} onClick={() => setDevice(x.id)}><x.icon aria-hidden="true" />{x.label}</button>)}</div>
            <label className="ks-select"><span>Page</span><select value={page} onChange={(e) => setPage(e.target.value)}>{pages.map((p) => <option key={p.href} value={p.href}>{p.label}</option>)}</select></label>
            <div role="group" aria-label="Colours to edit and show" className="ks-tabs"><button type="button" aria-pressed={side === "light"} onClick={() => setSide("light")}>Light</button><button type="button" aria-pressed={side === "dark"} onClick={() => setSide("dark")}>Dark</button></div>
          </div>
          <div ref={box} className="ks-devicebox" style={{ height: d.height * scale }}><iframe ref={frame} key={page} src={page} title={`${d.label} preview`} style={{ width: d.width, height: d.height, transform: `scale(${scale})` }} onLoad={send} /></div>
        </div>
      </div>
    </div>
  );
}

/** A small drawing of a look in its own colours: a menu, a heading and a few linked dots. */
function LookCard({ settings }: { settings: DesignSettings }) {
  const side: ThemeSide = text(settings, "theme") === "dark" ? "dark" : "light", c = (k: string) => color(settings, k, side), serif = text(settings, "headingFont") === "serif", r = Math.min(8, num(settings, "radius") / 1.6);
  const dots: [number, number, number, string][] = [[122, 52, 8, "accent"], [96, 34, 4.5, "node.place"], [150, 36, 5, "node.person"], [160, 62, 4, "node.event"], [98, 74, 5, "node.manuscript"], [134, 82, 4, "node.gurbani"], [174, 82, 3.4, "node.concept"]];
  return <svg viewBox="0 0 200 104" aria-hidden="true"><rect width="200" height="104" fill={c("bg")} /><rect width="56" height="104" fill={c("surface")} /><text x="8" y="17" fontSize="11" fontWeight="700" fill={c("ink")} fontFamily={serif ? "Georgia, serif" : "system-ui, sans-serif"}>Khoji</text>{[28, 40, 52, 64, 76].map((y, i) => <rect key={y} x="8" y={y} width={[34, 28, 36, 24, 31][i]} height="4" rx="2" fill={i === 0 ? c("accent") : c("ink")} opacity={i === 0 ? 1 : 0.35} />)}<rect x="66" y="12" width="124" height="84" rx={r} fill={c("surface")} stroke={c("ink")} strokeOpacity="0.16" />{dots.slice(1).map(([x, y]) => <line key={`${x}-${y}`} x1="122" y1="52" x2={x} y2={y} stroke={c("ink")} strokeOpacity="0.3" />)}{dots.map(([x, y, s, k]) => <circle key={`${x}.${y}`} cx={x} cy={y} r={s} fill={c(k)} />)}</svg>;
}

function Control({ def, value, side, onChange }: { def: SettingDef; value: SettingValue; side: ThemeSide; onChange: (v: SettingValue) => void }) {
  const id = `set-${def.key.replace(/\W/g, "-")}`, changed = !same(value, defaultOf(def));
  const both = def.type === "color" ? (value as { light: string; dark: string }) : null, shown = both ? both[side] : value;
  const [hex, setHex] = useState<string | null>(null);
  return (
    <li className="ks-control">
      <div className="ks-controlhead"><label htmlFor={id}>{def.label}{def.type === "color" && <small> {side}</small>}</label>{changed && <button type="button" className="ks-textbutton" aria-label={`Reset ${def.label}`} onClick={() => onChange(defaultOf(def))}>Reset</button>}</div>
      {def.type === "range" && <div className="ks-range"><input id={id} type="range" min={def.min} max={def.max} step={def.step} value={Number(value)} onChange={(e) => onChange(Number(e.target.value))} /><output htmlFor={id}>{Number(value)}{def.unit}</output></div>}
      {def.type === "choice" && <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>{def.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
      {both && <div className="ks-colour"><input id={id} type="color" value={String(shown)} onChange={(e) => onChange({ ...both, [side]: e.target.value })} /><input type="text" aria-label={`${def.label}, colour code`} value={hex ?? String(shown)} maxLength={7} onChange={(e) => { const v = e.target.value; setHex(v); if (/^#[0-9a-f]{6}$/i.test(v)) onChange({ ...both, [side]: v.toLowerCase() }); }} onBlur={() => setHex(null)} /></div>}
      {def.help && <p className="ks-meta">{def.help}</p>}
    </li>
  );
}
