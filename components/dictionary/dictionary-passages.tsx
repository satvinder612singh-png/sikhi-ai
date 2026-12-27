"use client";

import { angHref } from "@/lib/ang-reference";
import Link from "next/link";

import { ArrowUpRight, ArrowLeft, ArrowRight, BookOpen, Files, ScanLine, Library } from "lucide-react";
import { passages, sourcesFor, totalHits } from "@/lib/dictionary-passages";
import { useLocale } from "@/components/locale-provider";

export function DictionaryPassages({
  forms,
  form,
  onForm,
  recordId,
  onRecord: go,
}: {
  forms: string[];
  form: string;
  onForm: (v: string) => void;
  recordId: string | null;
  onRecord: (id: string) => void;
}) {
  const { locale } = useLocale();
  const t = (en: string, pa: string) => (locale === "pa" ? pa : en);
  const records = passages[form];
  const angs = Array.from(new Set(records.map((x) => x.ang)));

  const current = records.find((r) => r.id === recordId) ?? records[0];
  const ang = current.ang;

  const entries = records.filter((r) => r.ang === ang);
  const index = entries.indexOf(current);
  const src = sourcesFor(current);
  const hits = (n: number) => n + " " + (n === 1 ? t("match", "ਵਾਰ") : t("matches", "ਵਾਰ"));
  const heading = records.some((x) => x.kind === "heading");
  return (
    <div className="ws-evidence">
      <div className="ws-kicker">
        <BookOpen size={16} aria-hidden />
        {t("Sri Guru Granth Sahib Ji", "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ")}
      </div>
      <h3>{t("Where it appears", "ਸ਼ਬਦ ਕਿੱਥੇ ਆਉਂਦਾ ਹੈ")}</h3>
      {forms.length > 1 && (
        <div
          className="ws-forms"
          role="group"
          aria-label={t("Compare spellings", "ਸ਼ਬਦ ਰੂਪਾਂ ਦੀ ਤੁਲਨਾ")}
        >
          {forms.map((f) => (
            <button key={f} type="button" onClick={() => onForm(f)} aria-pressed={form === f}>
              <span lang="pa" className="font-gurmukhi">
                {f}
              </span>
              <span>{totalHits(passages[f])}</span>
            </button>
          ))}
        </div>
      )}
      <p className="ws-scope">
        {current.digital
          ? t(
              "Digital matches only. These rows still need a print check.",
              "ਡਿਜੀਟਲ ਨਤੀਜੇ। ਛਪੀ ਕਾਪੀ ਨਾਲ ਮਿਲਾਨ ਬਾਕੀ ਹੈ।",
            )
          : heading
            ? t(
                "1 heading and 3 verse matches on Ang 917.",
                "ਅੰਗ ੯੧੭ ਉੱਤੇ ਸਿਰਲੇਖ ਵਿੱਚ ੧ ਅਤੇ ਤੁਕਾਂ ਵਿੱਚ ੩ ਵਾਰ।",
              )
            : t(
                "Exact spelling on the Angs shown below.",
                "ਹੇਠਾਂ ਦਿੱਤੇ ਅੰਗਾਂ ਉੱਤੇ ਇਸੇ ਸ਼ਬਦ ਰੂਪ ਦੀ ਗਿਣਤੀ।",
              )}
      </p>
      <div className="ws-angs" role="group" aria-label={t("Choose an Ang", "ਅੰਗ ਚੁਣੋ")}>
        {angs.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={n === ang}
            onClick={() => {
              go(records.find((r) => r.ang === n)!.id);
            }}
          >
            <strong>
              {t("Ang", "ਅੰਗ")} {n}
            </strong>
            <span>{hits(totalHits(records.filter((x) => x.ang === n)))}</span>
          </button>
        ))}
      </div>
      <div className="ws-record">
        <div className="ws-line" aria-live="polite">
          <strong>
            {current.kind === "heading"
              ? t("Heading", "ਸਿਰਲੇਖ")
              : current.kind === "invocation"
                ? t("Invocation", "ਮੰਗਲਾਚਰਨ")
                : t("Verse", "ਤੁਕ")}
            {current.count > 1 ? " · " + hits(current.count) : ""}
          </strong>
          <span>{current.id}</span>
          {entries.length > 1 && (
            <div className="ws-step">
              <button
                type="button"
                aria-label={t("Previous reference", "ਪਿਛਲਾ ਹਵਾਲਾ")}
                disabled={index === 0}
                onClick={() => go(entries[index - 1].id)}
              >
                <ArrowLeft size={16} />
              </button>
              {index + 1} / {entries.length}
              <button
                type="button"
                aria-label={t("Next reference", "ਅਗਲਾ ਹਵਾਲਾ")}
                disabled={index === entries.length - 1}
                onClick={() => go(entries[index + 1].id)}
              >
                <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
        {current.note && <p>{t(...current.note)}</p>}
        <div className="ws-sources">
          {!current.digital && (
            <a href={src.print} target="_blank" rel="noopener noreferrer">
              <ScanLine size={16} />
              <span>
                {t("SGPC print", "ਛਪੀ ਕਾਪੀ")} ↗
                <small>
                  PDF {src.page}
                  {current.row ? " · " + t("row", "ਕਤਾਰ") + " " + current.row : ""}
                </small>
              </span>
            </a>
          )}
          <a href={src.primary} target="_blank" rel="noopener noreferrer">
            <Files size={16} />
            <span>
              Shabad OS ↗
              <small>
                SSA2 · {t("line", "ਸਤਰ")} {current.line}
              </small>
            </span>
          </a>
          <a href={src.compare} target="_blank" rel="noopener noreferrer">
            <Library size={16} />
            <span>
              SriGranth ↗
              <small>
                {t("Ang", "ਅੰਗ")} {ang}
              </small>
            </span>
          </a>
        </div>
      </div>
      <div className="ws-actions">
        <Link href={angHref(ang)}>
          {t("Read Ang", "ਅੰਗ ਪੜ੍ਹੋ")} {ang} <ArrowUpRight size={16} />
        </Link>
        <details>
          <summary>{t("About the sources", "ਸਰੋਤਾਂ ਬਾਰੇ")}</summary>
          <p>
            {t(
              "Shabad OS cites SGPC’s Shabadaarth. Its line numbers can differ from the rows counted in print. SriGranth credits the Gurbani CD team. Counts cover only the selected spelling and Angs.",
              "ਸ਼ਬਦ ਓਐਸ ਦਾ ਸਰੋਤ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਦਾ ਸ਼ਬਦਾਰਥ ਹੈ। ਛਪੀਆਂ ਕਤਾਰਾਂ ਤੇ ਡਿਜੀਟਲ ਸਤਰਾਂ ਦੇ ਨੰਬਰ ਵੱਖਰੇ ਹੋ ਸਕਦੇ ਹਨ। ਸ੍ਰੀ ਗ੍ਰੰਥ ਨੇ ਗੁਰਬਾਣੀ ਸੀਡੀ ਟੀਮ ਨੂੰ ਸਿਹਰਾ ਦਿੱਤਾ ਹੈ। ਗਿਣਤੀ ਸਿਰਫ਼ ਚੁਣੇ ਰੂਪ ਅਤੇ ਅੰਗਾਂ ਲਈ ਹੈ।",
            )}
          </p>
        </details>
      </div>
    </div>
  );
}
