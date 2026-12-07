import type { Metadata } from "next";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { NitnemSanctuary } from "@/components/nitnem/nitnem-sanctuary";
import { NITNEM_BANIS } from "@/lib/nitnem-data";

export const metadata: Metadata = {
  title: "Personal Nitnem Sanctuary | Learn Sikhi",
  description:
    "Find daily Nitnem and study compositions in the original sources.",
};

export const dynamic = "force-dynamic";

export default function NitnemPage() {
  if (process.env.NITNEM_SOURCE_PERMISSION_CONFIRMED === "true") {
    return <NitnemSanctuary />;
  }
  return (
    <>
      <Header solid />
      <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <h1 className="font-serif text-3xl font-bold">Personal Nitnem Sanctuary</h1>
        <p>Find each composition in BaniDB. In-page reading is pending source permission.</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {NITNEM_BANIS.map(bani => (
            <li key={bani.baniId} className="rounded-xl border p-3" style={{ borderColor: "var(--border-subtle)" }}>
              <a className="font-semibold underline" href={`https://api.banidb.com/v2/banis/${bani.baniId}`}>
                {bani.titleEn} <span lang="pa">· {bani.titlePa}</span>
              </a>
              <p style={{ color: "var(--theme-text-muted)" }}>{bani.sourceRef}</p>
            </li>
          ))}
        </ul>
        <p>
          Compare the daily readings with the{" "}
          <a className="underline" href="https://sgpc.net/storage/2025/06/Sikh-Rehat-Maryada-English-n.pdf#page=20">SGPC Sikh Rehat Maryada</a>.
        </p>
      </main>
      <Footer />
    </>
  );
}
