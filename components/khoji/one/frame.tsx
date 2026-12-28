import "@/app/discover.css";
import "@/app/khoji/one.css";
import { CmsSection } from "@/components/cms/editable-text";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { GURUS, TOPICS } from "@/lib/khoji-one/curated";
import { KhojiOne } from "./explorer";

/** The page around Khoji. The list of Gurus is in the page itself, so it can be read before anything else arrives. */
export function KhojiFrame({ base, guru, preview }: { base: string; guru?: string; preview?: boolean }) {
  const first = GURUS.map((g) => ({ id: g.id, label: g.label, pa: g.pa, date: g.y1 ? `${g.y0}–${g.y1}` : `Guru ${g.guru}`, href: `/khoji/gurus/${g.slug}`, empty: !(g.id in TOPICS) }));
  return (
    <div className="discover-preview-root kx-frame flex min-h-screen flex-col"><Header solid />
      <main className="w-full flex-1"><CmsSection sectionKey="khoji.one" label="Khoji" defaultOrder={0} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it."><KhojiOne base={base} guru={guru} first={first} preview={preview} /></CmsSection></main>
      <Footer /></div>
  );
}
