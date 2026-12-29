import { publicPath } from "@/lib/khoji-one/public-path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isFounder, listGurus } from "@/lib/gurus/store";

export default async function Page() {
  const founder = await isFounder(), list = await listGurus(founder);
  if (!list.length && !founder) notFound();
  if (!founder) await publicPath("/gurus", "/khoji");
  return (
    <>
      <p className="dr-title">The Gurus</p>
      {founder && <p className="wd-hidden">You can see everything here. Visitors only see what you publish. <Link className="wd-link" href="/gurus/manage">Open your research desk</Link></p>}
      <ul className="gr-cards gr-big">{list.map(({ guru: g, open }) => <li key={g.slug}><Link href={g.href ?? `/gurus/${g.slug}`}><small>{g.years}</small><b>{g.name}</b><span>{g.about}</span>{founder && !g.href && <small>{open} records</small>}</Link></li>)}</ul>
    </>
  );
}
