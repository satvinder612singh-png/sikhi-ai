import type { Con, Ev, Kind, LinkType, TabId, TrackId } from "./types";

/**
 * Decisions a person can read and check: which records are the same person or place, how each Guru’s research is arranged,
 * and links that the published chapters support. Nothing here is guessed by the computer; its own guesses wait on the Founder’s desk.
 */
export const GURUS: { id: string; slug: string; label: string; pa: string; y0?: number; y1?: number; guru?: string; alt: string[]; sum: string; src?: string }[] = [
  { id: "guru-nanak", slug: "guru-nanak-dev", label: "Sri Guru Nanak Dev Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ", y0: 1469, y1: 1539, guru: "until 1539", alt: ["Baba Nanak", "Nanak"], sum: "The first Guru. He travelled, taught and sang, and founded the community at Kartarpur." },
  { id: "guru-angad", slug: "guru-angad-dev", label: "Sri Guru Angad Dev Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਅੰਗਦ ਦੇਵ ਜੀ", y0: 1504, y1: 1552, guru: "1539–1552", alt: ["Bhai Lehna Ji", "Lehna"], sum: "The second Guru. He led the Sikhs from Khadur Sahib, where Mata Khivi Ji cared for the langar." },
  { id: "guru-amar-das", slug: "guru-amar-das", label: "Sri Guru Amar Das Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਅਮਰ ਦਾਸ ਜੀ", y0: 1479, y1: 1574, guru: "1552–1574", alt: ["Amar Das", "Baba Amar Das"], sum: "The third Guru. He led the Sikhs from Goindwal Sahib, with its langar and baoli. Anand Sahib is his Bani." },
  { id: "guru-ram-das", slug: "guru-ram-das", label: "Sri Guru Ram Das Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਰਾਮ ਦਾਸ ਜੀ", y0: 1534, y1: 1581, guru: "1574–1581", alt: ["Bhai Jetha", "Jetha"], sum: "The fourth Guru. He is remembered as the founder of Ramdaspur, later Amritsar.", src: "https://eos.learnpunjabi.org/RAM%20DAS%20GURU(1534-1581).html" },
  { id: "guru-arjan", slug: "guru-arjan-dev", label: "Sri Guru Arjan Dev Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ", y0: 1563, y1: 1606, guru: "1581–1606", alt: ["Arjan", "Arjun"], sum: "The fifth Guru. The Adi Granth was compiled in his time, in 1604." },
  { id: "guru-hargobind", slug: "guru-hargobind", label: "Sri Guru Hargobind Sahib Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਹਰਿਗੋਬਿੰਦ ਸਾਹਿਬ ਜੀ", y0: 1595, y1: 1644, guru: "1606–1644", alt: ["Har Gobind"], sum: "The sixth Guru, linked with Miri-Piri and Sri Akal Takht Sahib." },
  { id: "guru-har-rai", slug: "guru-har-rai", label: "Sri Guru Har Rai Sahib Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਹਰਿ ਰਾਇ ਸਾਹਿਬ ਜੀ", y0: 1630, y1: 1661, guru: "1644–1661", alt: ["Hari Rai"], sum: "The seventh Guru, at Kiratpur Sahib." },
  { id: "guru-har-krishan", slug: "guru-har-krishan", label: "Sri Guru Har Krishan Sahib Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਹਰਿ ਕ੍ਰਿਸ਼ਨ ਸਾਹਿਬ ਜੀ", y0: 1656, y1: 1664, guru: "1661–1664", alt: ["Harkrishan", "Har Kishan"], sum: "The eighth Guru, who became Guru as a child." },
  { id: "guru-tegh-bahadur", slug: "guru-tegh-bahadur", label: "Sri Guru Tegh Bahadur Sahib Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਤੇਗ ਬਹਾਦਰ ਸਾਹਿਬ ਜੀ", y0: 1621, y1: 1675, guru: "1665–1675", alt: ["Teg Bahadur"], sum: "The ninth Guru, who gave his life in Delhi in 1675." },
  { id: "guru-gobind-singh", slug: "guru-gobind-singh", label: "Sri Guru Gobind Singh Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ", y0: 1666, y1: 1708, guru: "1675–1708", alt: ["Gobind Rai", "Dasam Guru"], sum: "The tenth Guru. The Khalsa was created in his time, in 1699." },
  { id: "guru-granth-sahib", slug: "guru-granth-sahib", label: "Sri Guru Granth Sahib Ji", pa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ", y0: 1708, guru: "since 1708", alt: ["SGGS", "Adi Granth", "Granth Sahib"], sum: "The eternal Guru of the Sikhs." },
];
export const ORDER = GURUS.map((g) => g.id);
/** Edition slugs and the older addresses lead to the same Guru. */
export const guruBySlug = (s: string) => GURUS.find((g) => g.slug === s || g.id === s) ?? null;

/** The same person, place or event, recorded more than once. The first number is kept; the others lead to it, and every record’s own words stay. */
export const SAME: string[][] = [
  // Gurus
  ["guru-nanak", "F012-B01-P13", "F013-B01-P03"], ["guru-angad", "F012-B02-P01", "F013-B04-P02"], ["guru-amar-das", "F012-B05-P04"], ["guru-ram-das", "F013-B11-P02", "F013-B14-P01"], ["guru-granth-sahib", "work-sri-guru-granth-sahib", "F013-SRC-sggs"],
  // People
  ["pers-mata-khivi", "F012-B05-P02", "F012-B02-P06", "F013-B04-P03", "F013-B08-P01", "F013-B09-P02"], ["pers-bhai-gurdas", "F013-B02-P08", "F013-B02-P09"], ["mata-sulakhni", "F012-B04-P01"], ["baba-sri-chand", "F012-B04-P02"], ["baba-lakhmi-das", "F012-B04-P03"], ["daulat-khan-lodi", "F012-B01-P06"], ["person-babur", "F012-B01-P10"], ["person-sheikh-ibrahim", "F012-B01-P14"], ["person-sheikh-farid", "F013-B07-P03"],
  ["F013-B04-P01", "F012-B02-P12"], ["F013-B05-P01", "F013-B06-P05", "F012-B05-P01", "F012-B04-P04"], ["F013-B01-P01", "F012-B01-P01"], ["F013-B05-P03", "F013-B08-P02", "F012-B04-P08"], ["F013-B05-P05", "F012-B02-P10"], ["F013-B05-P06", "F013-B06-P02", "F012-B02-P11"], ["F013-B06-P01", "F013-B06-P06"], ["F013-B10-P03", "F013-B10-P14", "F012-B05-P08"], ["F013-B04-P04", "F012-B02-P14"], ["F013-B02-P04", "F013-B02-P10", "F013-B07-P02", "F013-B14-P04"], ["F013-B02-P05", "F013-B02-P11", "F013-B14-P03"], ["F013-B02-P07", "F013-B09-P01"], ["F013-B06-P03", "F013-B10-P01"], ["F013-B10-P02", "F013-B11-P03"], ["F013-B03-P03", "F013-B13-P01"], ["F013-B13-P02", "F013-B14-P02"], ["F013-B07-P01", "F013-B07-P06"], ["F012-B05-P05", "F012-B04-P06"], ["F012-B05-P07", "F012-B03-P01"],
  // Places. A gurdwara keeps its own dot, apart from its town.
  ["loc-nankana", "F012-B01-L09"], ["loc-sultanpur", "F013-B10-L02"], ["loc-goindwal", "F013-B01-L05", "F013-B06-L01", "F013-B07-L02", "F013-B08-L01", "F013-B11-L03", "F013-B12-L01", "F013-B14-L01", "F012-B05-L02"], ["place-khadur-sahib", "F013-B01-L04", "F013-B04-L02", "F013-B05-L01", "F012-B05-L01", "F012-B02-L03"], ["loc-lahore", "F013-B01-L02", "F013-B12-L02", "F012-B01-L01"], ["loc-amritsar", "F013-B06-L08", "gurd-harmandir-sahib"], ["loc-anandpur", "gurd-anandpur-sahib"], ["loc-damdama", "gurd-damdama-sahib"], ["loc-nanded", "gurd-hazur-sahib"], ["batala", "F013-B06-L06"], ["loc-sirhind", "F013-B01-L03", "F013-B12-L03", "F012-B01-L03"], ["udasi-multan", "F013-B15-L05", "F012-B01-L02"], ["place-kabul", "F013-B15-L04", "F012-B01-L06"], ["place-panipat", "F013-B15-L01"], ["place-uch-sharif", "F012-B01-L11"], ["place-sarai-naga", "F012-B01-L08", "F012-B02-L01"], ["loc-kartarpur-ravi", "F012-B02-L07"], ["F013-B01-L01", "F013-B02-L01", "F013-B04-L01", "F012-B02-L05"], ["F013-B15-L02", "F012-B01-L05"], ["F013-B10-L01", "F012-B05-L08"], ["F013-B06-L04", "F013-B09-L01"], ["udasi-haridwar", "F013-B03-L01"], ["udasi-kurukshetra", "F013-B11-L01"],
  // Events
  ["hist-1469-prakash", "world-ev-h05g-w001", "F013-B01-T05", "F012-B01-T04"], ["F013-B02-T01", "F013-B01-T06", "F013-B15-T01"], ["F012-B02-T02", "F012-B01-T16", "F013-B15-T11"], ["F013-B14-T01", "F013-B02-T04", "F013-B15-T23"], ["F013-B02-T02", "F013-B15-T10"], ["F013-B14-T02", "F013-B02-T05", "F013-B15-T33"], ["event-jyoti-jot-1539", "F013-B15-T24", "F012-B05-T02"], ["F013-B04-T01", "F012-B03-T06"], ["event-chausa-1539", "F012-B05-T01"], ["event-kannauj-1540", "F012-B05-T04"], ["F013-B04-T03", "F012-B05-T05"], ["F013-B04-T02", "F013-B15-T26"], ["F013-B05-T02", "F012-B05-T08"], ["F013-B05-T03", "F012-B05-T11", "F013-B15-T30"], ["F013-B06-T01", "F012-B05-T09"], ["F013-B14-T04", "F013-B15-T44"], ["F013-B11-T04", "F013-B15-T32"], ["F013-B11-T03", "F013-B15-T41"], ["F013-B11-T02", "F013-B15-T39"],
  ["event-adi-granth-1604", "hist-1604-adi-granth", "F013-B07-T04"], ["event-khalsa-1699", "hist-1699-khalsa"], ["event-muktsar-1705", "hist-1705-muktsar"], ["event-nanded-1708", "hist-1708-granth-guruship"], ["event-kartarpur-1521", "hist-1521-kartarpur"],
  ["F013-B01-T01", "F012-B01-T01"], ["F013-B01-T04", "F012-B01-T02"], ["F013-B01-T07", "F012-B01-T05"], ["world-ev-h05g-w014", "F012-B01-T07"], ["world-ev-h05g-w018", "F012-B01-T09"], ["world-ev-h05g-w020", "F012-B01-T10", "F013-B15-T08"], ["world-ev-h05g-w024", "F013-B15-T09"], ["world-ev-h05g-w028", "F013-B15-T13"], ["world-ev-h05g-w013", "F013-B15-T05"], ["world-ev-h05g-w016", "F013-B15-T06", "F012-B01-T08"], ["world-ev-h05g-w017", "F013-B15-T07"], ["world-ev-h05g-w025", "F012-B01-T18"], ["world-ev-h05g-w037", "F013-B15-T17"], ["world-ev-h05g-w038", "F013-B15-T18"], ["world-ev-h05g-w040", "F013-B15-T19"], ["world-ev-h05g-w045", "F013-B15-T22"],
  // Sources
  ["work-vaaran-bhai-gurdas", "F013-SRC-gurdas"], ["work-baburnama", "F013-SRC-babur"],
];
/** Records that look alike and are kept apart on purpose. The computer never proposes these again. */
export const APART: [string, string][] = [["F013-B13-P07", "F013-B01-P01"], ["F013-B11-P05", "F012-B01-P07"], ["F012-B03-P02", "F012-B05-P07"], ["F013-B10-P13", "F012-B05-P07"], ["F013-B10-P13", "F012-B03-P02"], ["loc-kartarpur-doaba", "loc-kartarpur-ravi"], ["place-srinagar", "place-srinagar-kashmir"], ["udasi-achal-batala", "batala"], ["F013-B14-L02", "loc-lahore"], ["F013-B05-L02", "loc-goindwal"], ["F013-B06-L03", "F013-B01-L01"], ["loc-nankana", "janam-asthan"], ["gurdwara-ber-sahib", "loc-sultanpur"], ["place-gurdwara-darbar-sahib-kartarpur", "place-gurdwara-sri-darbar-sahib"], ["F013-B05-P02", "F013-B05-P05"], ["F013-B05-P02", "F013-B05-P06"], ["world-ev-h05g-w012", "world-ev-h05g-w042"], ["F013-B06-T04", "F013-B06-T07"], ["F013-B02-T01", "F013-B02-T06"], ["F013-B02-T02", "F013-B02-T07"], ["F013-B06-T01", "F013-B06-T06"], ["person-sheikh-farid", "person-sheikh-ibrahim"]];

export const KIND_OF: Record<string, Kind> = Object.fromEntries((
  [["debate", "udasi-classification-debate concept-baghdad-inscription concept-nur-shah concept-south-india-attribution concept-jyoti-jot-dates concept-twin-memorials concept-ritual-debate janeu-tradition-vs-ang471 concept-migratory-folklore work-paranavitana-inscription work-gunawardana-1967"], ["sakhi", "sacha-sauda-tradition"], ["work", "ms-kartarpur-bir ms-damdama-bir ms-sri-gur-sobha ex-kartarpur-folio ex-khalsa-1699 pub-mahan-kosh pub-making-sikh-scripture"], ["person", "person-bhatts"], ["event", "guru-nanak-marriage-batala sultanpur-stay-and-bein saidpur-sack-1520-1521 childhood-education-accounts"], ["period", "punjab-15c-world delhi-sultanate-lodi-era bhakti-sufi-nath-landscape period-1469-1539-world"], ["teaching", "women-dignity-ang473"]] as [Kind, string][]
).flatMap(([k, ids]) => ids.split(" ").map((i) => [i, k])));

/** Every Guru has the same list of topics, so a reader always knows where to look. A topic with no records says so. */
export type TopicRule = { id: string; label: string; tab: TabId; docs?: string; ids?: string; kinds?: Kind[]; batches?: string; /** Also every record of this Guru that the research marks as disputed. */ disputed?: boolean; /** Also every manuscript of this Guru. */ ms?: boolean };
const T = (id: string, label: string, tab: TabId, r: Omit<TopicRule, "id" | "label" | "tab"> = {}): TopicRule => ({ id, label, tab, ...r });
export const TOPICS: Record<string, TopicRule[]> = {
  "guru-granth-sahib": [T("compiled", "How it was compiled", "manuscripts", { ids: "event-adi-granth-1604 ms-kartarpur-bir ms-damdama-bir event-nanded-1708 F013-B07-P01" }), T("after", "Sikh history after 1708", "related", { ids: "hist-1710-sirhind hist-1737-bhai-mani-singh hist-1799-lahore-sarkar hist-1873-singh-sabha hist-1925-gurdwara-act hist-1947-modern-panth" })],
  "guru-nanak": [
    T("birth", "Birth and childhood", "life", { docs: "world-before-guru-nanak talwandi-birth-family talwandi-birth-family-in-depth", ids: "hist-1469-prakash loc-nankana janam-asthan rai-bular mehta-kalu mata-tripta punjab-15c-world" }),
    T("family", "Family", "family", { docs: "marriage-family-life marriage-family-life-in-depth family-early-life-more", ids: "mehta-kalu mata-tripta bebe-nanaki mata-sulakhni baba-sri-chand baba-lakhmi-das guru-nanak-marriage-batala batala" }),
    T("education", "Education", "life", { docs: "childhood-education childhood-education-in-depth", ids: "childhood-education-accounts gurbani-patti-likhi janeu-tradition-vs-ang471" }),
    T("sultanpur", "Sultanpur Lodhi", "life", { docs: "sultanpur-lodhi sultanpur-journeys-more bhai-mardana-rababi-heritage", ids: "loc-sultanpur gurdwara-ber-sahib sultanpur-stay-and-bein daulat-khan-lodi bebe-nanaki bhai-mardana person-bhai-lalo" }),
    T("udasis", "Udasis", "map", { docs: "udasi-classifications saidpur-eminabad haridwar kurukshetra-thanesar varanasi-kashi achal-batala pakpattan-ajodhan multan mecca baghdad gaya jagannath-puri bengal assam tibet-ladakh-pathar-sahib sikkim-gurudongmar-chungthang nepal-kathmandu-nanak-math uttarakhand-nanakmatta-reetha-sahib remaining-himalayan-claims-and-routes kashmir sindh south-india sri-lanka-sangladeep western-india-gujarat medina-arabian-peninsula afghanistan-peshawar central-asia-iran", ids: "udasi-classification-debate", kinds: ["journey"] }),
    T("journeys", "Historical journeys", "map", { kinds: ["journey"] }), T("places", "Places", "map", { kinds: ["place"] }),
    T("kartarpur", "Kartarpur", "life", { docs: "establishment-of-kartarpur development-of-sikh-institutions", ids: "loc-kartarpur-ravi event-kartarpur-1521 concept-early-followers concept-dharamsal concept-gurdwara-origins concept-early-kirtan person-ajita-randhawa F013-B05-P01 place-dera-baba-nanak place-ravi place-gurdwara-darbar-sahib-kartarpur" }),
    T("gurbani", "Gurbani", "gurbani", { docs: "gurbani-and-historical-context", kinds: ["gurbani"] }),
    T("teachings", "Teachings", "gurbani", { docs: "core-spiritual-philosophy social-transformation", kinds: ["teaching"] }),
    T("economy", "Economic philosophy", "economy", { docs: "economics-of-kartarpur", ids: "concept-kartarpur-economy concept-persian-wheel concept-kirat-vand-chhakna concept-punjab-farming-year concept-dasvandh-masands work-ostrom-1990 work-sen-1999 concept-cinnamon-monopoly community-khatri-merchants sacha-sauda-tradition" }),
    T("people", "Contemporary personalities", "people", { kinds: ["person", "community"] }),
    T("politics", "Mughal and Lodi history", "politics", { docs: "political-power-lodis-babur-baburvani", ids: "delhi-sultanate-lodi-era person-babur daulat-khan-lodi saidpur-sack-1520-1521 gurbani-baburvani world-ev-h05g-w014 world-ev-h05g-w025 world-ev-h05g-w036 world-ev-h05g-w040", kinds: ["power"] }),
    T("world", "Global history", "world", { docs: "parallel-world-history-1469-1539 parallel-world-history-and-chronology", kinds: ["world"] }),
    T("succession", "Succession", "life", { docs: "bhai-lehna-and-succession jyoti-jot-1539", ids: "guru-angad concept-succession-1539 concept-inheritance-law event-jyoti-jot-1539 F013-B04-T01 gurbani-ramkali-vaar gurbani-ramkali-sadd concept-nanak-signature" }),
    T("debates", "Historical debates", "debates", { kinds: ["debate"], disputed: true }),
    T("manuscripts", "Manuscripts", "manuscripts", { docs: "textual-manuscript-history", ids: "ms-kartarpur-bir ms-damdama-bir work-b40-janamsakhi work-puratan-janamsakhi concept-early-manuscripts concept-gurmukhi-history concept-sialkoti-paper ex-kartarpur-folio" }),
    T("sources", "Primary sources", "sources", { kinds: ["work"] }),
    T("sakhis", "Sakhis", "sakhis", { ids: "work-janamsakhi-tradition work-makke-madine-di-gosht concept-nur-shah concept-migratory-folklore", kinds: ["sakhi"] }),
  ],
  "guru-angad": [
    T("birth", "Birth and childhood", "life", { docs: "F012-B01 F012-B02", ids: "F012-B02-T02 place-sarai-naga F012-B02-T04" }), T("family", "Family", "family", { ids: "F012-B02-P02 F012-B02-P03 F012-B02-P04 F012-B02-P07 F012-B02-P08 pers-mata-khivi F013-B05-P05 F013-B05-P06 F013-B04-P01 F012-B02-P13 F013-B04-P04" }),
    T("meeting", "Meeting Guru Nanak Dev Ji", "life", { docs: "F012-B03 F012-B04A", batches: "03", ids: "loc-kartarpur-ravi" }), T("khadur", "Khadur Sahib", "life", { docs: "F012-B05A F012-B05B F012-B05C", ids: "place-khadur-sahib F013-B04-T01 F012-B05-L04 F012-B05-L05 F012-B05-L06 F012-B05-T03 F012-B05-P03" }),
    T("institutions", "Langar and Sangat", "institutions", { docs: "F012-B05D", ids: "pers-mata-khivi concept-langar-khadur F012-B05-P05 F012-B05-P06 F013-B05-P03 gurbani-ang-967" }), T("gurmukhi", "Gurmukhi", "gurbani", { docs: "F012-B06C", ids: "concept-gurmukhi-history hist-1539-gurumukhi-langar" }), T("gurbani", "Gurbani", "gurbani", { kinds: ["gurbani"] }),
    T("people", "Contemporary personalities", "people", { docs: "F012-B05E", kinds: ["person", "community"] }), T("economy", "Social and economic history", "economy", { docs: "F012-B04C" }), T("politics", "Political circumstances", "politics", { docs: "F012-B05F", ids: "event-chausa-1539 event-kannauj-1540 F013-B04-T03 F013-B05-T02 person-sher-shah F012-B05-T06 F012-B05-T07 F012-B05-T10", kinds: ["power"] }), T("world", "Global history", "world", { kinds: ["world"] }),
    T("sakhis", "Sakhis", "sakhis", { docs: "F012-B04B F012-B05G", kinds: ["sakhi"] }), T("succession", "Succession", "life", { ids: "guru-amar-das F013-B05-T03 F013-B06-T01 loc-goindwal" }), T("places", "Places", "map", { kinds: ["place"] }), T("debates", "Historical debates", "debates", { kinds: ["debate"], disputed: true }), T("manuscripts", "Manuscripts", "manuscripts", { ms: true }), T("manuscripts", "Manuscripts", "manuscripts"), T("sources", "Primary sources", "sources", { kinds: ["work"] }),
  ],
  "guru-amar-das": [
    T("birth", "Birth and family background", "life", { docs: "F013-B01 F013-B02", ids: "F013-B02-T01 F013-B02-T06 F013-B01-L01" }), T("family", "Family", "family", { ids: "F013-B02-P01 F013-B02-P02 F013-B02-P03 F013-B02-P04 F013-B02-P05 F013-B02-P06 F013-B02-P07 F013-B04-P04 F013-B13-P02 F013-B14-P05 F013-B14-P07 pers-bhai-gurdas" }),
    T("seeking", "Search, seva and Khadur Sahib", "life", { docs: "F013-B03 F013-B04 F013-B05", ids: "F013-B04-P01 guru-angad place-khadur-sahib F013-B04-T02 F013-B05-T01 F013-B05-T03 udasi-haridwar" }), T("goindwal", "Goindwal Sahib", "life", { docs: "F013-B06", ids: "loc-goindwal F013-B06-T01 F013-B06-T04 F013-B06-T06 F013-B06-T07 F013-B06-P01 F013-B06-P03 F013-B06-P04 F013-B06-T03" }),
    T("gurbani", "Gurbani", "gurbani", { docs: "F013-B07", kinds: ["gurbani"] }), T("institutions", "Langar and Manjis", "institutions", { docs: "F013-B08 F013-B10", ids: "F013-B08-T01 F013-B10-T01 F013-B10-T02 concept-manjis F013-B10-P02 F013-B10-P05 F013-B10-P06" }), T("women", "Women in his time", "institutions", { docs: "F013-B09", ids: "F013-B04-P01 F013-B02-P07 F013-B09-P03 F013-B09-T01 F013-B09-T02 F013-B09-SK01" }),
    T("people", "Contemporary personalities", "people", { kinds: ["person", "community"] }), T("economy", "Social and economic history", "economy", { docs: "F013-B12", batches: "12" }), T("politics", "Akbar and political history", "politics", { docs: "F013-B11", batches: "11", kinds: ["power"] }), T("world", "Global history", "world", { docs: "F013-B15", kinds: ["world"] }),
    T("sakhis", "Sakhis", "sakhis", { docs: "F013-B13", kinds: ["sakhi"] }), T("succession", "Succession", "life", { docs: "F013-B14", ids: "guru-ram-das F013-B14-T03 F013-B14-T04 F013-B14-T01 F013-B14-T02" }), T("places", "Places", "map", { kinds: ["place"] }), T("debates", "Historical debates", "debates", { kinds: ["debate"], disputed: true }), T("manuscripts", "Manuscripts", "manuscripts", { ids: "F013-B07-P01 F013-B07-T02 F013-B07-T03 F013-B07-T05 F013-B07-T06 F013-SRC-gmann F013-SRC-goindcrit" }), T("sources", "Primary sources", "sources", { kinds: ["work"] }),
  ],
};
/** A short, plain name for the main places. The longer name stays as another name. */
export const NAME: Record<string, string> = { "loc-goindwal": "Goindwal Sahib", "loc-nankana": "Nankana Sahib (Talwandi)", "loc-sultanpur": "Sultanpur Lodhi", "loc-lahore": "Lahore", "loc-kartarpur-ravi": "Kartarpur Sahib", "loc-kartarpur-doaba": "Kartarpur (Doaba)", "loc-amritsar": "Amritsar", "loc-tarn-taran": "Tarn Taran Sahib", "loc-anandpur": "Anandpur Sahib", "loc-sirhind": "Sirhind", "loc-muktsar": "Muktsar Sahib", "loc-damdama": "Damdama Sahib (Talwandi Sabo)", "loc-patna": "Patna Sahib", "loc-nanded": "Hazur Sahib, Nanded", "udasi-kurukshetra": "Kurukshetra", "F013-B05-P01": "Baba Buddha Ji", "F013-B05-P06": "Datu", "ms-kartarpur-bir": "Kartarpur Bir (1604)", "place-panipat": "Panipat", "F013-B06-L04": "Haripur (Guler)", "concept-langar-khadur": "Langar at Khadur Sahib", "concept-manjis": "The Manjis of Goindwal", "concept-kartarpur-economy": "The economy of Kartarpur" };
/** Which Gurus a record of later Sikh history belongs to. */
export const GURU_OF: Record<string, string[]> = {
  "event-adi-granth-1604": ["guru-arjan", "guru-granth-sahib"], "ms-kartarpur-bir": ["guru-arjan", "guru-granth-sahib"], "ms-damdama-bir": ["guru-gobind-singh", "guru-tegh-bahadur", "guru-granth-sahib"], "event-nanded-1708": ["guru-gobind-singh", "guru-granth-sahib"], "event-khalsa-1699": ["guru-gobind-singh"], "event-muktsar-1705": ["guru-gobind-singh"], "hist-1606-akal-takht": ["guru-hargobind"], "hist-1675-martyrdom": ["guru-tegh-bahadur"], "hist-1539-gurumukhi-langar": ["guru-angad"], "loc-amritsar": ["guru-ram-das", "guru-arjan", "guru-hargobind"], "loc-anandpur": ["guru-gobind-singh"], "loc-damdama": ["guru-gobind-singh"], "loc-nanded": ["guru-gobind-singh"], "loc-muktsar": ["guru-gobind-singh"], "loc-paonta": ["guru-gobind-singh"], "loc-chamkaur": ["guru-gobind-singh"], "loc-patna": ["guru-gobind-singh"], "loc-tarn-taran": ["guru-arjan"], "loc-kartarpur-doaba": ["guru-arjan"], "pers-mai-bhago": ["guru-gobind-singh"], "pers-bhai-mani-singh": ["guru-gobind-singh"], "ms-sri-gur-sobha": ["guru-gobind-singh"], "ex-khalsa-1699": ["guru-gobind-singh"], "ex-kartarpur-folio": ["guru-arjan", "guru-granth-sahib"], "loc-goindwal": ["guru-angad", "guru-amar-das", "guru-ram-das", "guru-arjan"], "loc-lahore": ["guru-ram-das", "guru-arjan", "guru-amar-das", "guru-angad"], "pers-bhai-gurdas": ["guru-arjan", "guru-hargobind", "guru-amar-das", "guru-nanak"], "F013-B06-T05": ["guru-arjan"], "F013-B15-T36": ["guru-arjan", "guru-ram-das"], "F013-B14-T01": ["guru-ram-das", "guru-amar-das"], "F013-B14-T02": ["guru-ram-das", "guru-amar-das"], "F013-B14-T03": ["guru-ram-das", "guru-amar-das"], "F013-B02-P07": ["guru-amar-das", "guru-ram-das"], "F013-B14-L02": ["guru-ram-das"], "place-khadur-sahib": ["guru-angad", "guru-amar-das", "guru-nanak"], "loc-kartarpur-ravi": ["guru-nanak", "guru-angad"], "pers-mata-khivi": ["guru-angad", "guru-nanak", "guru-amar-das"], "concept-langar-khadur": ["guru-angad"], "hist-1710-sirhind": ["guru-granth-sahib"], "hist-1737-bhai-mani-singh": ["guru-granth-sahib"], "hist-1799-lahore-sarkar": ["guru-granth-sahib"], "hist-1873-singh-sabha": ["guru-granth-sahib"], "hist-1925-gurdwara-act": ["guru-granth-sahib"], "hist-1947-modern-panth": ["guru-granth-sahib"], "concept-manjis": ["guru-amar-das"], "concept-dasvandh-masands": ["guru-nanak"], "concept-gurmukhi-history": ["guru-angad", "guru-nanak"],
};

/** Links that the published research itself states. Each one names the record or passage it rests on. */
type L = [a: string, t: LinkType, b: string, ev: Ev[], src: string, say?: string];
export const LINKED: L[] = [
  ...ORDER.slice(0, 9).map((a, i): L => [a, "succeeded", ORDER[i + 1], i < 3 ? ["E2", "E3"] : ["E4", "E6"], i === 0 ? "Var of Satta and Balwand, Ang 966–967; chapter “Bhai Lehna Ji and the succession”" : i === 1 ? "Var of Satta and Balwand, Ang 967–968; chapter “Twelve years of seva”" : i === 2 ? "Sadd, Ang 923–924; chapter “Succession of Guru Ram Das Ji”" : "Encyclopaedia of Sikhism, Punjabi University"]),
  ["guru-gobind-singh", "succeeded", "guru-granth-sahib", ["E4"], "Record “Eternal Guruship of Sri Guru Granth Sahib Ji (1708)”"],
  ["guru-angad", "met", "loc-kartarpur-ravi", ["E4"], "Chapter “Life at Kartarpur”", "served Guru Nanak Dev Ji at"], ["guru-angad", "lived", "place-khadur-sahib", ["E3", "E4"], "Chapter “Establishment of Khadur Sahib”"], ["guru-angad", "born", "place-sarai-naga", ["E4"], "Chapter “Birth, Family, Childhood and Upbringing”"],
  ["pers-mata-khivi", "family", "guru-angad", ["E4"], "Chapter “Birth, Family, Childhood and Upbringing”", "was married to"], ["pers-mata-khivi", "lived", "place-khadur-sahib", ["E2", "E4"], "Ang 967"], ["pers-mata-khivi", "served", "concept-langar-khadur", ["E2"], "Var of Satta and Balwand, Ang 967", "cared for"], ["concept-langar-khadur", "at", "place-khadur-sahib", ["E2", "E4"], "Ang 967", "was held at"],
  ["concept-langar-khadur", "leads", "F013-B08-T01", ["E6"], "Chapter “Langar, Pangat, equality and social transformation”", "came before"], ["concept-kartarpur-economy", "leads", "concept-langar-khadur", ["E6"], "Chapter “The economics of Kartarpur”", "came before"], ["F013-B08-T01", "at", "loc-goindwal", ["E2"], "Ang 968"], ["guru-amar-das", "related", "F013-B08-T01", ["E2"], "Ang 968", "held langar:"],
  ["guru-amar-das", "served", "guru-angad", ["E3", "E4"], "Chapter “Twelve years of seva, Khadur Sahib and the succession”"], ["guru-amar-das", "lived", "loc-goindwal", ["E3"], "Bhai Gurdas; chapter “Establishment and development of Goindwal Sahib”"], ["guru-amar-das", "born", "F013-B01-L01", ["E4"], "Encyclopaedia of Sikhism; chapter “Birth, ancestry, childhood, family and occupation”"], ["guru-amar-das", "lived", "place-khadur-sahib", ["E4"], "Chapter “Twelve years of seva”", "served for years at"],
  ["F013-B04-P01", "family", "guru-angad", ["E4"], "Chapter “Bibi Amro Ji”", "was the daughter of"], ["F013-B04-P01", "met", "guru-amar-das", ["E4", "E5"], "Sakhi “The song before dawn”", "brought Gurbani to"], ["F013-B04-P01", "lived", "F013-B01-L01", ["E4"], "Chapter “Bibi Amro Ji”"],
  ["guru-ram-das", "born", "F013-B14-L02", ["E4"], "Macauliffe 1909, vol. 2, ch. 6"], ["guru-ram-das", "family", "F013-B02-P07", ["E4"], "Macauliffe 1909, vol. 2, ch. 6", "was married to"], ["guru-arjan", "family", "guru-ram-das", ["E4"], "Chapter “Succession of Guru Ram Das Ji”", "was the son of"], ["guru-ram-das", "founded", "loc-amritsar", ["E4", "E6"], "Encyclopaedia of Sikhism"], ["guru-arjan", "took_part", "F013-B06-T05", ["E1", "E6"], "Pashaura Singh 2005, p. 51"], ["F013-B11-P01", "took_part", "F013-B06-T05", ["E1", "E6"], "Pashaura Singh 2005, p. 51"],
  ["guru-arjan", "related", "ms-kartarpur-bir", ["E4", "E6"], "Record “Adi Granth / Kartarpur Bir”", "had compiled"], ["event-adi-granth-1604", "leads", "guru-granth-sahib", ["E4", "E6"], "Record “Compilation and Installation of the Adi Granth”"], ["guru-hargobind", "took_part", "hist-1606-akal-takht", ["E4"], "Record “Miri-Piri and Sri Akal Takht Sahib”"], ["hist-1606-akal-takht", "at", "loc-amritsar", ["E4"], "Record “Miri-Piri and Sri Akal Takht Sahib”"], ["guru-tegh-bahadur", "took_part", "hist-1675-martyrdom", ["E4"], "Record “Martyrdom of Guru Tegh Bahadur Ji in Delhi”"], ["guru-gobind-singh", "took_part", "event-muktsar-1705", ["E4"], "Record “Battle of Khidrane Di Dhab”"], ["event-khalsa-1699", "at", "loc-anandpur", ["E4"], "Record “Vaisakhi 1699”"], ["event-nanded-1708", "at", "loc-nanded", ["E4"], "Record “Eternal Guruship”"], ["event-muktsar-1705", "at", "loc-muktsar", ["E4"], "Record “Battle of Khidrane Di Dhab”"], ["event-nanded-1708", "leads", "guru-granth-sahib", ["E4"], "Record “Eternal Guruship”"],
  ["event-jyoti-jot-1539", "at", "loc-kartarpur-ravi", ["E4"], "Chapter “Jyoti Jot, September 1539”"], ["F013-B04-T01", "at", "loc-kartarpur-ravi", ["E4"], "Chapter “Bhai Lehna Ji and the succession”"], ["guru-angad", "took_part", "F013-B04-T01", ["E2", "E4"], "Ang 966–967"], ["guru-nanak", "took_part", "F013-B04-T01", ["E2", "E4"], "Ang 966–967"], ["guru-nanak", "took_part", "event-jyoti-jot-1539", ["E4"], "Chapter “Jyoti Jot, September 1539”"], ["person-sher-shah", "took_part", "event-chausa-1539", ["E1", "E6"], "Record “Battle of Chausa”"], ["person-sher-shah", "took_part", "event-kannauj-1540", ["E1", "E6"], "Record “Battle of Kannauj”"], ["hist-1539-gurumukhi-langar", "at", "place-khadur-sahib", ["E4"], "Record “Systematisation of Gurmukhi”"], ["guru-angad", "related", "concept-gurmukhi-history", ["E4", "E6"], "Chapter “Guru Angad Dev Ji’s Contribution to Gurmukhi”", "is linked with"],
  ["janam-asthan", "in", "loc-nankana", ["E6"], "Same town", "stands in"], ["gurdwara-ber-sahib", "in", "loc-sultanpur", ["E6"], "Same town", "stands in"], ["F012-B05-L04", "in", "place-khadur-sahib", ["E6"], "Same town", "stands in"], ["F012-B05-L05", "in", "place-khadur-sahib", ["E6"], "Same town", "stands in"], ["F012-B05-L06", "in", "place-khadur-sahib", ["E6"], "Same town", "stands in"], ["place-gurdwara-darbar-sahib-kartarpur", "in", "loc-kartarpur-ravi", ["E6"], "Same town", "stands in"], ["F013-B14-L02", "in", "loc-lahore", ["E6"], "Part of the city", "is in"],
  ["guru-amar-das", "related", "concept-manjis", ["E4"], "'Manji', Encyclopaedia of Sikhism", "is linked with"], ["concept-manjis", "at", "loc-goindwal", ["E4"], "'Manji', Encyclopaedia of Sikhism", "is linked with"], ["F013-B07-P01", "related", "F013-B07-T02", ["E6", "E7"], "Mann 2001", "is named as the scribe of"], ["F013-B05-P01", "met", "guru-angad", ["E3", "E4"], "Chapter “Seclusion and Rediscovery”", "searched for and found"], ["F013-B05-P01", "met", "guru-amar-das", ["E4"], "Chapter “Twelve years of seva”", "served in the time of"], ["F013-B05-P03", "related", "gurbani-ramkali-vaar", ["E2"], "Ang 966–968", "sang"], ["F013-B05-P03", "lived", "place-khadur-sahib", ["E4"], "Chapter “Sangat, Pangat and Institutional Development”"], ["F013-B06-P01", "related", "loc-goindwal", ["E4"], "Chapter “Establishment and development of Goindwal Sahib”", "is linked with the founding of"], ["pers-bhai-gurdas", "family", "guru-amar-das", ["E4"], "Chapter “Birth, ancestry, childhood, family and occupation”", "is said to be a nephew of"], ["event-kartarpur-1521", "at", "loc-kartarpur-ravi", ["E4"], "Record “Settlement of Kartarpur”"],
];

/** World events: the tracks each one belongs to. The year and the source come from the record itself. */
const W = (s: string) => Object.fromEntries(s.trim().split(/\s*\n\s*/).map((l) => { const [id, ...tr] = l.split(/\s+/); return [id, tr as TrackId[]]; }));
export const WORLD_TRACKS: Record<string, TrackId[]> = W(`
w001 sikh punjab
w002 casia politics print
w003 europe politics
w004 americas politics
w005 china politics
w006 india politics
w007 india politics
w008 africa trade economy
w009 mughal casia
w010 europe religion
w011 india politics
w012 china politics
w013 africa trade
w014 mughal india politics
w015 europe religion mideast
w016 americas trade
w017 africa politics
w018 india politics
w019 africa mideast religion
w020 india trade
w021 casia politics
w022 india politics
w023 india science
w024 mideast politics religion
w025 mughal casia politics
w026 casia politics
w027 europe science print americas
w028 india politics
w029 africa politics religion
w030 india casia trade
w031 china trade
w032 europe print
w033 europe science ottoman
w034 ottoman mideast africa politics
w035 mughal europe religion
w036 mughal punjab politics
w037 americas politics
w038 europe trade religion print
w039 europe economy religion
w040 mughal india politics
w041 africa trade economy
w042 mughal china politics
w043 ottoman europe africa politics
w044 india casia politics
w045 americas politics
w046 ottoman mideast mughal politics
F013-B01-T07 india politics
F013-B01-T08 europe trade
F013-B01-T09 ottoman europe politics
F013-B03-T03 europe religion print
F013-B05-T04 ottoman europe politics
F013-B07-T05 sikh print
F013-B07-T06 sikh print
F013-B08-T03 europe religion politics
F013-B09-T03 britain politics
F013-B10-T03 mughal punjab politics
F013-B10-T04 europe religion
F013-B11-T05 mughal india economy
F013-B12-T01 mughal punjab economy
F013-B12-T02 americas economy trade
F013-B12-T03 china americas trade economy
F013-B13-T02 sikh print
F013-B13-T03 sikh print
F013-B13-T04 sikh print
F013-B14-T05 europe religion
F013-B15-T02 europe politics
F013-B15-T03 britain politics
F013-B15-T04 india religion
F013-B15-T12 africa trade
F013-B15-T14 india trade
F013-B15-T15 europe ottoman religion print
F013-B15-T16 ottoman politics
F013-B15-T20 china print
F013-B15-T21 mughal politics
F013-B15-T27 europe religion
F013-B15-T28 europe china science print
F013-B15-T29 americas europe economy religion
F013-B15-T31 americas print
F013-B15-T34 mughal mideast politics
F013-B15-T35 mughal india print politics
F013-B15-T37 india politics
F013-B15-T38 ottoman politics
F013-B15-T40 china politics
F013-B15-T42 ottoman china trade
F013-B15-T43 india religion print
F013-B15-T51 china politics
F013-B15-T53 ottoman europe politics
hist-1737-bhai-mani-singh sikh punjab
hist-1710-sirhind sikh punjab politics
hist-1799-lahore-sarkar sikh punjab politics
hist-1873-singh-sabha sikh punjab religion print
hist-1925-gurdwara-act sikh punjab religion politics
hist-1947-modern-panth sikh punjab politics
F013-B15-T25 mughal punjab politics
event-chausa-1539 mughal politics
event-kannauj-1540 mughal politics
F013-B04-T03 mughal punjab politics
event-portuguese-lanka-1505 india trade
event-jeddah-siege-1517 mideast ottoman trade
event-humayun-gujarat-1535 mughal india politics
event-kandahar-1522 mughal casia politics
event-arghun-sindh-1520 india politics
event-arghun-multan-1526 punjab politics
event-babur-invasions-1524 mughal punjab politics
saidpur-sack-1520-1521 mughal punjab politics
`);
export const CLASS_CON: Record<string, Con> = { A: "documented", B: "documented", C: "possible", D: "compare", E: "same", F: "possible" };

/** How a chapter names a book in its own words. It is used to link each chapter with the sources it really names. */
export const CITED: Record<string, RegExp> = {
  "F013-SRC-mac2": /Macauliffe[^\n]{0,200}?(?:vol\.? ?(?:2|II)\b)/i, "work-vaaran-bhai-gurdas": /Bhai Gurdas|Gurdas, Bhai/, "work-mcleod-1968": /Guru Nanak and the Sikh Religion/, "work-b40-janamsakhi": /\bB40\b/, "work-puratan-janamsakhi": /\bPuratan\b/, "work-janamsakhi-tradition": /Janamsakhi Tradition/,
  "work-grewal": /Guru Nanak in History/, "work-grewal-sikhs-punjab": /The Sikhs of the Punjab/, "F013-SRC-grewal": /The Sikhs of the Punjab|Grewal 1999/, "pub-mahan-kosh": /Mahan ?[Kk]osh/, "work-encyclopaedia-sikhism": /Encyclopa?edia of Sikhism/, "work-baburnama": /Babur-? ?[Nn]ama/, "work-nanak-prakash": /Nanak Prakash/, "work-gian-singh": /T(?:a)?warikh Guru Khalsa/,
  "F013-SRC-suraj": /Suraj (?:Prakash|Granth)/, "F013-SRC-mahima": /Mahima Prakash(?! Vartak)/, "F013-SRC-mahimav": /Mahima Prakash Vartak/, "F013-SRC-bansa": /Bansa?valinama/, "F013-SRC-mann": /The Making of Sikh Scripture|Mann 2001/, "F013-SRC-dhillon": /Early Sikh Scriptural Tradition|Dhillon 1999/, "F013-SRC-iran": /Hambly/,
  "work-ostrom-1990": /Governing the Commons/, "work-sen-1999": /Development as Freedom/, "ms-kartarpur-bir": /Kartarpur Bir/, "ms-damdama-bir": /Damdami? Bir/, "work-tarikh-i-rashidi": /Tarikh-i-Rashidi/, "work-hutchison-vogel": /Hutchison/, "work-oberoi-1994": /Oberoi/, "work-gyan-ratnavali": /Gyan Ratnavali/, "work-hassu-teli": /Hassu Teli/, "work-mann-2010": /Guru Nanak.s Life and Legacy/, "work-petech-ladakh": /Petech/, "work-atkinson": /Atkinson/, "work-banerjee": /Banerjee/, "work-atlas-1976": /Atlas: Travels of Guru Nanak/, "work-pran-sangali": /Pran Sangali/, "work-makke-madine-di-gosht": /Makke Madine/, "work-vaar-41": /Vaar 41/,
};

/** Dated events that a chapter treats in its own words, where the research had not filed the two together. */
export const TREATS: Record<string, string> = {
  "doc-bhai-lehna-and-succession": "event-jyoti-jot-1539",
  "doc-economics-of-kartarpur": "event-kartarpur-1521",
  "doc-development-of-sikh-institutions": "event-kartarpur-1521",
  "doc-south-india": "world-ev-h05g-w028 world-ev-h05g-w020",
  "doc-kashmir": "world-ev-h05g-w044",
  "doc-central-asia-iran": "world-ev-h05g-w002 world-ev-h05g-w024 world-ev-h05g-w026",
  "doc-bengal": "world-ev-h05g-w018",
  "doc-multan": "event-arghun-multan-1526",
  "doc-mecca": "world-ev-h05g-w034",
  "doc-baghdad": "world-ev-h05g-w046",
  "doc-nepal-kathmandu-nanak-math": "world-ev-h05g-w007",
  "doc-textual-manuscript-history": "event-adi-granth-1604",
  "doc-assam": "world-ev-h05g-w018",
  "doc-social-transformation": "event-kartarpur-1521",
  "F012-B04A": "event-kartarpur-1521 F012-B03-T05",
  "F012-B04B": "event-jyoti-jot-1539",
  "F012-B04C": "event-jyoti-jot-1539",
  "F012-B05B": "F012-B05-T03 event-jyoti-jot-1539",
  "F012-B05C": "event-jyoti-jot-1539",
  "F012-B05D": "hist-1539-gurumukhi-langar F012-B05-T06",
  "F012-B05E": "F012-B05-T06",
  "F012-B06C": "hist-1539-gurumukhi-langar"
};

/** Records of the published research that are manuscripts. */
export const MANUSCRIPTS = ["ms-kartarpur-bir", "ms-damdama-bir", "work-b40-janamsakhi", "ex-kartarpur-folio"];
