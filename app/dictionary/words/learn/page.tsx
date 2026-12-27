import { notFound } from "next/navigation";
import { LearnWords } from "@/components/words/learn";
import { home, mayOpen } from "@/lib/words/store";

export default async function Page() {
  const who = await mayOpen();
  if (!who) notFound();
  return <LearnWords day={(await home(who)).day} />;
}
