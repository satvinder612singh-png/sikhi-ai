import { notFound } from "next/navigation";
import { ManageWords } from "@/components/words/manage";
import { readSettings, whoAsks } from "@/lib/words/store";

export default async function Page() {
  if (!(await whoAsks()).founder) notFound();
  return <ManageWords first={await readSettings()} />;
}
