import { NextRequest } from "next/server";
import { getPublicCached, setPublicCached } from "@/lib/public-content-cache";
import {
  fetchBaniDbJson,
  normalizeBaniDbVerse,
  type BaniSectionPage,
  type NormalizedHukamnama,
  type NormalizedShabad,
  type NormalizedVerse,
} from "@/lib/banidb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// There is deliberately no built-in scripture fallback. Gurbani shown on this
// site comes from BaniDB at request time, with BaniDB's own attributions. When
// BaniDB cannot be reached the API says so instead of substituting a fixed
// Shabad (an earlier fallback presented one as "today's Hukamnama" and carried
// translations with no named source).
const UNAVAILABLE = "Gurbani can't be loaded right now. Please try again in a few minutes.";

function groupVersesIntoSections(
  verses: NormalizedVerse[],
  baniId: number
): BaniSectionPage[] {
  if (verses.length === 0) return [];

  // For Sukhmani Sahib (baniId 31), group into 24 Ashtpadis when possible
  if (baniId === 31 && verses.length >= 24) {
    const sections: BaniSectionPage[] = [];
    let currentVerses: NormalizedVerse[] = [];
    let ashtpadiNum = 1;

    for (const v of verses) {
      const isSalokStart =
        v.gurmukhiUnicode.includes("ਸਲੋਕੁ") && currentVerses.length > 6;
      if (isSalokStart && ashtpadiNum < 24) {
        sections.push({
          sectionIndex: ashtpadiNum,
          title: `Ashtpadi ${ashtpadiNum}`,
          gurmukhiTitle: `ਅਸਟਪਦੀ ${ashtpadiNum}`,
          verses: currentVerses,
        });
        ashtpadiNum++;
        currentVerses = [v];
      } else {
        currentVerses.push(v);
      }
    }
    if (currentVerses.length > 0) {
      sections.push({
        sectionIndex: ashtpadiNum,
        title: `Ashtpadi ${ashtpadiNum}`,
        gurmukhiTitle: `ਅਸਟਪਦੀ ${ashtpadiNum}`,
        verses: currentVerses,
      });
    }
    return sections;
  }

  // Group into Pauris / Chhands (~10–14 verses per page, splitting cleanly on numbered Pauri endings like ॥੧॥, ॥੨॥)
  const pages: BaniSectionPage[] = [];
  let bucket: NormalizedVerse[] = [];
  let pageNum = 1;

  for (let i = 0; i < verses.length; i++) {
    const v = verses[i];
    bucket.push(v);
    const endsPauri = /॥\s*[੦-੯0-9]+\s*॥/.test(v.gurmukhiUnicode);
    if ((endsPauri && bucket.length >= 6) || bucket.length >= 14) {
      pages.push({
        sectionIndex: pageNum,
        title: `Pauri / Section ${pageNum}`,
        gurmukhiTitle: `ਪਉੜੀ / ਭਾਗ ${pageNum}`,
        verses: bucket,
      });
      pageNum++;
      bucket = [];
    }
  }

  if (bucket.length > 0) {
    pages.push({
      sectionIndex: pageNum,
      title: `Pauri / Section ${pageNum}`,
      gurmukhiTitle: `ਪਉੜੀ / ਭਾਗ ${pageNum}`,
      verses: bucket,
    });
  }

  return pages;
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const mode = searchParams.get("mode");
  const angParam = searchParams.get("ang");
  const baniIdParam = searchParams.get("baniId");
  const shabadIdParam = searchParams.get("shabadId");
  const rawQuery = (searchParams.get("q") || "").trim();
  const explicitType = searchParams.get("searchtype");

  // 0. Live Ang-by-Ang Lookup (1–1430) with Prof. Sahib Singh Darpan Teeka: GET /api/banidb?ang=...
  if (angParam) {
    const angNum = Math.max(1, Math.min(1430, Number(angParam) || 1));
    const angCacheKey = `ang:${angNum}`;
    const cachedAng = getPublicCached<Record<string, unknown>>("banidb", angCacheKey);
    if (cachedAng) {
      return Response.json(cachedAng, {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      });
    }

    const data = await fetchBaniDbJson(
      `https://api.banidb.com/v2/angs/${angNum}`,
      7500
    );

    const rawPageVerses = Array.isArray(data?.page)
      ? data.page
      : Array.isArray(data?.verses)
      ? data.verses
      : [];

    if (rawPageVerses.length > 0) {
      const verses: NormalizedVerse[] = rawPageVerses
        .map((v: any) =>
          normalizeBaniDbVerse(v, {
            pageNo: angNum,
            raag: v?.raag,
            writer: v?.writer,
          })
        )
        .filter((v: NormalizedVerse) => Boolean(v.gurmukhiUnicode));

      if (verses.length > 0) {
        const angPayload = {
          ok: true,
          source: "banidb-live",
          ang: angNum,
          count: verses.length,
          raag: verses[0]?.raag || "Sri Guru Granth Sahib Ji",
          writer: verses[0]?.writer || "Sikh Gurus & Bhagats",
          verses,
        };
        setPublicCached("banidb", angCacheKey, angPayload, 30 * 60 * 1000);
        return Response.json(angPayload, {
          headers: {
            "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
          },
        });
      }
    }

    return Response.json({ ok: false, ang: angNum, error: "This Ang can't be loaded right now. Please try again in a few minutes." }, { status: 503 });
  }

  // 1. Daily Sri Darbar Sahib Hukamnama: GET /api/banidb?mode=hukamnama
  if (mode === "hukamnama") {
    const data = await fetchBaniDbJson("https://api.banidb.com/v2/hukamnamas/today");

    if (data && Array.isArray(data.shabads) && data.shabads.length > 0) {
      const firstShabad = data.shabads[0];
      const info = firstShabad?.shabadInfo || {};
      const rawVerses = data.shabads.flatMap((s: any) =>
        Array.isArray(s.verses) ? s.verses : []
      );
      const verses: NormalizedVerse[] = rawVerses
        .map((v: any) => normalizeBaniDbVerse(v, info))
        .filter((v: NormalizedVerse) => Boolean(v.gurmukhiUnicode));

      if (verses.length > 0) {
        const gregObj = data.date?.gregorian;
        const nanakObj = data.date?.nanakshahi?.english;
        const gregorianDate = gregObj
          ? `${gregObj.day || ""}, ${gregObj.month || ""} ${gregObj.date || ""}, ${
              gregObj.year || ""
            }`.replace(/^,\s*/, "")
          : "";
        const nanakshahiDate = nanakObj
          ? `${nanakObj.date || ""} ${nanakObj.monthName || ""}, Samvat ${
              nanakObj.year || "558"
            }`
          : "";

        const hukamnama: NormalizedHukamnama = {
          gregorianDate,
          nanakshahiDate,
          ang: Number(info.pageNo ?? verses[0]?.pageNo ?? 611),
          raag: info?.raag?.english || verses[0]?.raag || "Raag Sorath",
          writer:
            info?.writer?.english || verses[0]?.writer || "Sri Guru Granth Sahib Ji",
          titleGurmukhi: verses[0]?.gurmukhiUnicode || "",
          verses,
        };

        return Response.json({
          ok: true,
          source: "banidb-live",
          hukamnama,
        });
      }
    }

    return Response.json({ ok: false, error: "Today's Hukamnama can't be loaded right now. Please try again in a few minutes." }, { status: 503 });
  }

  // 2. Complete Bani Lookup for Nitnem & Sukhmani Sahib Reader: GET /api/banidb?baniId=...
  if (baniIdParam) {
    const baniIdNum = Number(baniIdParam);
    if (!/^[1-9]\d*$/.test(baniIdParam) || !Number.isSafeInteger(baniIdNum)) {
      return Response.json({ ok: false, error: "Invalid Bani identifier." }, { status: 400 });
    }
    const baniCacheKey = `bani:${baniIdNum}`;
    const cachedBani = getPublicCached<Record<string, unknown>>("banidb", baniCacheKey);
    if (cachedBani) {
      return Response.json(cachedBani, {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      });
    }

    const data = await fetchBaniDbJson(
      `https://api.banidb.com/v2/banis/${encodeURIComponent(baniIdParam)}`,
      8000
    );

    if (data?.baniInfo?.baniID === baniIdNum && Array.isArray(data.verses) && data.verses.length > 0) {
      const info = data.baniInfo;
      const verses: NormalizedVerse[] = data.verses
        .map((v: any) => normalizeBaniDbVerse(v, info))
        .filter((v: NormalizedVerse) => Boolean(v.gurmukhiUnicode));

      const sections = groupVersesIntoSections(verses, baniIdNum);
      const payload = {
        ok: true,
        source: "banidb-live",
        baniInfo: {
          baniId: baniIdNum,
          nameGurmukhi: info?.unicode || "ਗੁਰਬਾਣੀ",
          nameEnglish: info?.english || "Nitnem Bani",
          writer: info?.writer?.english || verses[0]?.writer || "Sikh Gurus",
          raag: info?.raag?.english || "Sacred Bani",
        },
        sections,
        totalVerses: verses.length,
      };
      setPublicCached("banidb", baniCacheKey, payload, 60 * 60_000);
      return Response.json(payload, {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      });
    }

    return Response.json({ ok: false, error: "The requested Bani is temporarily unavailable." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }

  // 3. Full Shabad Lookup: GET /api/banidb?shabadId=...
  if (shabadIdParam) {
    const idNum = Number(shabadIdParam);
    const data = await fetchBaniDbJson(
      `https://api.banidb.com/v2/shabads/${encodeURIComponent(shabadIdParam)}`
    );

    if (data && Array.isArray(data.verses) && data.verses.length > 0) {
      const info = data.shabadInfo || {};
      const verses = data.verses.map((v: any) => normalizeBaniDbVerse(v, info));
      return Response.json({
        ok: true,
        source: "banidb-live",
        shabad: {
          shabadId: Number(info.shabadId ?? idNum),
          pageNo: Number(info.pageNo ?? verses[0]?.pageNo ?? 1),
          writer: info?.writer?.english || verses[0]?.writer || "Sri Guru Granth Sahib Ji",
          raag: info?.raag?.english || verses[0]?.raag || "Gurbani",
          verses,
        } satisfies NormalizedShabad,
      });
    }

    return Response.json({ ok: false, error: UNAVAILABLE }, { status: 503 });
  }

  // 4. Shabad Verse Search: GET /api/banidb?q=...
  if (!rawQuery) {
    return Response.json(
      { ok: false, error: "Please enter a search term or Gurmukhi initials." },
      { status: 400 }
    );
  }

  const words = rawQuery.split(/\s+/);
  const looksLikeInitials =
    words.length === 1 &&
    rawQuery.length >= 2 &&
    rawQuery.length <= 7 &&
    !/^(hukam|langar|peace|truth|woman|women|bliss|anand|nanak|guru|khivi|fear|light|kings|born|water|mind|love|grace)$/i.test(
      rawQuery
    );

  const searchOrder: number[] = explicitType
    ? [Number(explicitType), 3, 1, 2]
    : looksLikeInitials
    ? [1, 2, 3]
    : [3, 1, 2];

  const uniqueOrder = Array.from(new Set(searchOrder));

  for (const st of uniqueOrder) {
    const url = `https://api.banidb.com/v2/search/${encodeURIComponent(
      rawQuery
    )}?searchtype=${st}&results=10`;
    const data = await fetchBaniDbJson(url);
    if (data && Array.isArray(data.verses) && data.verses.length > 0) {
      const verses: NormalizedVerse[] = data.verses
        .map((v: any) => normalizeBaniDbVerse(v))
        .filter((v: NormalizedVerse) => Boolean(v.gurmukhiUnicode));
      if (verses.length > 0) {
        return Response.json({
          ok: true,
          source: "banidb-live",
          searchTypeUsed: st,
          verses,
        });
      }
    }
  }

  // BaniDB answered with nothing, or could not be reached: no substitute text.
  return Response.json({ ok: false, error: "No Gurbani lines were found, or the Gurbani search is unavailable right now. Try different words or an Ang number.", verses: [] }, { status: 200 });
}
