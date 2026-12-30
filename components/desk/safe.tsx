"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { when } from "@/components/founder/client";
import { guruName, GURUS } from "@/lib/desk/types";
import { useDesk } from "./desk";
import { download, messageOf, post, save } from "./load";

export function KeepSafe() {
  const { desk, reload } = useDesk(), [g, setG] = useState(""), [busy, setBusy] = useState<{ say: string; part: number } | null>(null), [done, setDone] = useState(""), [bad, setBad] = useState("");
  const get = async (slug: string) => { setBad(""); setDone(""); setBusy({ say: "Beginning…", part: 0 }); try { const items = desk.items.filter((i) => !slug || i.g === slug), day = new Date().toISOString().slice(0, 10), name = slug ? `LearnSikhi research, ${guruName(slug)}, ${day}` : `LearnSikhi, all my research, ${day}`, r = await download(desk, items, name, !slug, (say, part) => setBusy({ say, part })); save(`${name.replace(/,/g, "")}.zip`, r.data, "application/zip"); setDone(`Downloaded: ${r.records.toLocaleString("en-GB")} records and ${r.files} original files, ${(r.data.length / 1048576).toFixed(1)} MB. Every file in it has a checksum.`); } catch (e) { setBad(messageOf(e)); } setBusy(null); };
  const copy = async () => { setBad(""); setDone(""); setBusy({ say: "Making a copy on the server…", part: 0.5 }); try { let left = 1; for (let i = 0; i < 100 && left; i += 1) left = (await post<{ left: number }>("desk/backup", { do: "copy" })).left; await reload(); setDone("A new copy was made, read back and compared."); } catch (e) { setBad(messageOf(e)); } setBusy(null); };
  return <section className="ds-safe" aria-label="Keep it safe"><h2>Keep it safe</h2><p>All your research belongs to you. Take a full copy whenever you like, and keep it on your computer or in Google Drive.</p>
    <div className="ds-panel"><h3>A copy for you</h3><p>One ZIP file with every record, every older version, your original files, your answers and drafts, and your work from Khoji, the Gurus and the dictionary. You can read it without this website, and you can bring it back here.</p>
      <div className="fa-row"><button type="button" className="fa-primary ds-big" disabled={Boolean(busy)} onClick={() => void get("")}><Download size={19} aria-hidden />&nbsp;DOWNLOAD ALL MY RESEARCH</button></div>
      <div className="ds-inline"><label className="ds-pick"><span>Or only one Guru</span><select value={g} onChange={(e) => setG(e.target.value)}><option value="">Choose</option>{GURUS.filter(([k]) => desk.items.some((i) => i.g === k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><button type="button" disabled={!g || Boolean(busy)} onClick={() => void get(g)}>Download</button></div></div>
    {busy && <div className="ds-busy" role="status"><p>{busy.say}</p><progress value={busy.part} max={1} /></div>}{done && <p role="status" className="fa-good">{done}</p>}{bad && <p role="alert" className="fa-problem">{bad}</p>}
    <div className="ds-panel"><h3>The copy on the server</h3><p>{desk.backup ? `The last copy was made on ${when(desk.backup, true)}.` : "There is no copy on the server yet."} The desk makes a new one about once a week, when you open it, and keeps the last eight. It is in the same Google project as the website, so your own download above is the one that is truly apart.</p><button type="button" disabled={Boolean(busy) || !desk.items.length} onClick={() => void copy()}>Make a copy now</button></div>
    <div className="ds-panel"><h3>If something goes wrong</h3><p>Open the record and press Versions to bring an older text back. Archived records are in the Library under the step “Archived”. To bring back everything, press Add research and choose the ZIP file that you downloaded. Records that come back from a file have to be approved again.</p></div>
  </section>;
}
