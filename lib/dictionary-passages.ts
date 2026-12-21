// Locators only. Exact spellings are separate from dictionary search aliases.
// A row counts physical lines inside the print frame. SSA2 line numbers use a different scheme.
export const studyPaths = [
  { id: "dict-simran", name: "Simran", color: "gold", forms: ["ਸਿਮਰਨੁ", "ਸਿਮਰਨ", "ਸਿਮਰਨਿ"] },
  { id: "dict-anand", name: "Anand", color: "violet", forms: ["ਅਨੰਦੁ", "ਆਨੰਦੁ"] },
  { id: "dict-seva", name: "Seva", color: "mint", forms: ["ਸੇਵਾ"] },
  { id: "dict-naam", name: "Naam", color: "sky", forms: ["ਨਾਮੁ"] },
];

const scans: Record<number, [number, number]> = {
  262: [1, 543],
  263: [1, 545],
  286: [1, 591],
  305: [1, 629],
  917: [3, 393],
  1410: [4, 621],
};

export type Passage = {
  id: string;
  ang: number;
  line: number;
  row?: number;
  count: number;
  kind: "verse" | "heading" | "invocation";
  note?: [string, string];
  digital?: boolean;
};

function at(
  id: string,
  ang: number,
  line: number,
  row?: number,
  note?: [string, string],
  kind: Passage["kind"] = "verse",
  count = 1,
): Passage {
  return { id, ang, line, row, note, kind, count };
}

// Only the selected Angs were checked. Counts must never be presented as corpus totals.
export const passages: Record<string, Passage[]> = {
  ਸਿਮਰਨੁ: [
    at("AGJR", 262, 16, 25, [
      "The final vowel is visible. Note ੨੧ comes before the next word.",
      "ਅੰਤ ਦਾ ਔਂਕੜ ਦਿਸਦਾ ਹੈ। ਅੰਕ ੨੧ ਅਗਲੇ ਸ਼ਬਦ ਤੋਂ ਪਹਿਲਾਂ ਹੈ।",
    ]),
    at("EJU0", 263, 1, 2, [
      "Stanza 4 begins on the second printed row. Shabad OS lists line 1.",
      "ਚੌਥਾ ਬੰਦ ਛਪੀ ਹੋਈ ਦੂਜੀ ਕਤਾਰ ਵਿੱਚ ਸ਼ੁਰੂ ਹੁੰਦਾ ਹੈ। ਸ਼ਬਦ ਓਐਸ ਵਿੱਚ ਸਤਰ ੧ ਹੈ।",
    ]),
    at("RCH9", 263, 11, 18, ["At the close of stanza 6.", "ਛੇਵੇਂ ਬੰਦ ਦੇ ਅੰਤ ਵਿੱਚ।"]),
    at("9XQ5", 263, 15, 24, [
      "At the start of stanza 8. The two opening words are separate.",
      "ਅੱਠਵੇਂ ਬੰਦ ਦੇ ਸ਼ੁਰੂ ਵਿੱਚ। ਪਹਿਲੇ ਦੋ ਸ਼ਬਦ ਵੱਖਰੇ ਹਨ।",
    ]),
    at("09SC", 263, 18, 29, [
      "At the end of stanza 8. The closing numbers appear on row 30.",
      "ਅੱਠਵੇਂ ਬੰਦ ਦੇ ਅੰਤ ਵਿੱਚ। ਅੰਤਲੇ ਅੰਕ ਕਤਾਰ ੩੦ ਵਿੱਚ ਹਨ।",
    ]),
  ],
  ਸਿਮਰਨ: [at("Q6B1", 263, 7, 12), at("HRC3", 263, 14, 22), at("CK6D", 263, 18, 28)],
  ਸਿਮਰਨਿ: [
    { ...at("85Z8", 262, 13), digital: true, count: 1 },
    { ...at("6399", 262, 14), digital: true, count: 1 },
    { ...at("DSDL", 262, 14), digital: true, count: 1 },
    { ...at("KNE6", 262, 14), digital: true, count: 1 },
    { ...at("TXAN", 262, 15), digital: true, count: 1 },
    { ...at("XSRD", 262, 15), digital: true, count: 1 },
    { ...at("U2FY", 262, 16), digital: true, count: 1 },
    { ...at("7EG3", 262, 17), digital: true, count: 1 },
    { ...at("ZE9D", 262, 17), digital: true, count: 1 },
    { ...at("9M8H", 262, 18), digital: true, count: 1 },
    { ...at("MUSK", 262, 18), digital: true, count: 1 },
    { ...at("Q3X3", 262, 18), digital: true, count: 1 },
    { ...at("4CMH", 262, 19), digital: true, count: 1 },
    { ...at("JVZD", 262, 19), digital: true, count: 1 },
    { ...at("MS7M", 262, 19), digital: true, count: 1 },
    { ...at("YD0U", 263, 1), digital: true, count: 1 },
    { ...at("81SB", 263, 2), digital: true, count: 1 },
    { ...at("FZRY", 263, 2), digital: true, count: 1 },
    { ...at("U1MK", 263, 2), digital: true, count: 1 },
    { ...at("ZLNF", 263, 3), digital: true, count: 1 },
    { ...at("ZYNY", 263, 3), digital: true, count: 1 },
    { ...at("2LGR", 263, 12), digital: true, count: 1 },
    { ...at("C8X6", 263, 12), digital: true, count: 1 },
    { ...at("HCKU", 263, 12), digital: true, count: 1 },
    { ...at("1DT7", 263, 13), digital: true, count: 1 },
    { ...at("QA7Z", 263, 13), digital: true, count: 1 },
    { ...at("UE6M", 263, 13), digital: true, count: 1 },
    { ...at("PM9P", 263, 14), digital: true, count: 1 },
    { ...at("1V25", 263, 16), digital: true, count: 1 },
    { ...at("DTP8", 263, 16), digital: true, count: 1 },
    { ...at("MDYJ", 263, 16), digital: true, count: 1 },
    { ...at("5ZSJ", 263, 17), digital: true, count: 1 },
    { ...at("UQ5C", 263, 17), digital: true, count: 1 },
  ],
  ਅਨੰਦੁ: [
    at(
      "LTKA",
      917,
      1,
      1,
      ["The asterisk follows the heading.", "ਸਿਰਲੇਖ ਤੋਂ ਬਾਅਦ ਤਾਰੇ ਦਾ ਨਿਸ਼ਾਨ ਹੈ।"],
      "heading",
    ),
    at("2UEB", 917, 2, 2, [
      "The opening verse follows a dagger mark.",
      "ਪਹਿਲੀ ਤੁਕ ਤੋਂ ਪਹਿਲਾਂ † ਦਾ ਨਿਸ਼ਾਨ ਹੈ।",
    ]),
    at("439Z", 917, 4, 5, ["At the close of stanza 1.", "ਪਹਿਲੇ ਬੰਦ ਦੇ ਅੰਤ ਵਿੱਚ।"]),
    at("G2W5", 917, 18, 28, [
      "Word 4 is ਅਨੰਦੁ. Word 6 is ਆਨੰਦੁ.",
      "ਚੌਥਾ ਸ਼ਬਦ ਅਨੰਦੁ ਹੈ। ਛੇਵਾਂ ਸ਼ਬਦ ਆਨੰਦੁ ਹੈ।",
    ]),
  ],
  ਆਨੰਦੁ: [
    at(
      "ZDQR",
      917,
      16,
      25,
      ["Words 1, 2 and 6 have the same spelling.", "ਪਹਿਲਾ, ਦੂਜਾ ਅਤੇ ਛੇਵਾਂ ਸ਼ਬਦ ਇੱਕੋ ਤਰ੍ਹਾਂ ਲਿਖੇ ਹਨ।"],
      "verse",
      3,
    ),
    at("SCHK", 917, 17, 26),
    at("G2W5", 917, 18, 28, [
      "Word 6 is ਆਨੰਦੁ. Word 4 is ਅਨੰਦੁ.",
      "ਛੇਵਾਂ ਸ਼ਬਦ ਆਨੰਦੁ ਹੈ। ਚੌਥਾ ਸ਼ਬਦ ਅਨੰਦੁ ਹੈ।",
    ]),
  ],
  ਸੇਵਾ: [
    at("8BD6", 286, 11, undefined, [
      "Near the end of the 17th ashtapadi.",
      "ਸਤਾਰ੍ਹਵੀਂ ਅਸ਼ਟਪਦੀ ਦੇ ਅੰਤ ਨੇੜੇ।",
    ]),
    at("YS1X", 286, 19, undefined, ["Near the foot of the page.", "ਅੰਗ ਦੇ ਅੰਤ ਨੇੜੇ।"]),
  ],
  ਨਾਮੁ: [
    at("53MW", 262, 2),
    at("ZUNK", 262, 11),
    at("T3EK", 262, 13),
    at("VZQV", 305, 4),
    at("V6AR", 305, 16),
    at("BEPU", 305, 18),
    at("L6WE", 1410, 1, undefined, undefined, "invocation"),
  ],
};

export const totalHits = (items: Passage[]) => items.reduce((sum, x) => sum + x.count, 0);
export function sourcesFor({ ang, id }: Passage) {
  const [volume, page] = scans[ang];
  const book = "ShabdaarthSriGuruGranthSahibJi-Part" + volume;
  return {
    volume,
    page,
    print: "https://archive.org/download/" + book + "/" + book + "_text.pdf#page=" + page,
    primary:
      "https://github.com/shabados/database/blob/918c1d42d02e385e7ed48ef44994c75a2cb50293/collections/lines/" +
      id[0] +
      "/" +
      id.slice(0, 2) +
      "/" +
      id +
      ".toml",
    compare: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=" + ang,
  };
}
