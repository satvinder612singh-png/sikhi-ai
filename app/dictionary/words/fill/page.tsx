import { notFound } from "next/navigation";
import { FillWords } from "@/components/words/fill";
import { mayOpen } from "@/lib/words/store";

export default async function Page() { if (!(await mayOpen())?.editor) notFound(); return <FillWords />; }
