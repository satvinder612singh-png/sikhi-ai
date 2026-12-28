import Link from "next/link";
import { notFound } from "next/navigation";
import { ManageGurus } from "@/components/gurus/manage";
import { isFounder, progress, readSettings } from "@/lib/gurus/store";

export default async function Page() {
  if (!(await isFounder())) notFound();
  return <><p className="dr-crumb"><Link href="/gurus">The Gurus</Link></p><ManageGurus first={await progress(true)} settings={await readSettings()} /></>;
}
