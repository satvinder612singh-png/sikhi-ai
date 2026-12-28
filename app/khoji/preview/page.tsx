import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { KhojiFrame } from "@/components/khoji/one/frame";
import { isFounder, readOne } from "@/lib/khoji-one/store";

export const metadata: Metadata = { title: "Khoji, private preview", robots: { index: false, follow: false } };
/** The new Khoji for the Founder alone, until it is opened to everyone. */
export default async function KhojiPreview() {
  if (!(await isFounder())) notFound();
  if ((await readOne()).open) redirect("/khoji");
  return <KhojiFrame base="/khoji/preview" preview />;
}
