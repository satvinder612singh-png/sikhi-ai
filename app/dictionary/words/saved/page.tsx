import { notFound } from "next/navigation";
import { SavedWords } from "@/components/words/learn";
import { mayOpen } from "@/lib/words/store";

export default async function Page() {
  if (!(await mayOpen())) notFound();
  return <SavedWords />;
}
