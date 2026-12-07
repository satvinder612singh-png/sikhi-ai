/**
 * Verified Interactive Sikh Heritage Atlas Dataset.
 * Covers historical Gurdwaras, Guru Sahibaan journeys, historical cities,
 * key events, Sikh Misls & Sarkar-e-Khalsa centres, and linked manuscripts.
 *
 * Epistemological discipline:
 * - Coordinates identify modern documented settlements/sites (`exact_site`)
 *   or regional zones (`approximate_region`).
 * - Documented journeys are labelled explicitly as schematic historical
 *   corridors (`approximate_scholarly` or `disputed_route`), never presented
 *   as exact GPS tracks.
 */

import type { HistoricalPeriodId } from "@/lib/sikh-history-data";

export type AtlasCategory =
  | "all"
  | "gurdwara"
  | "guru_journey"
  | "city"
  | "event"
  | "misl_empire"
  | "manuscript";

export const ATLAS_CATEGORY_META: {
  id: AtlasCategory;
  labelEn: string;
  labelPa: string;
}[] = [
  { id: "all", labelEn: "All Heritage Sites", labelPa: "ਸਾਰੇ ਵਿਰਾਸਤੀ ਅਸਥਾਨ" },
  { id: "gurdwara", labelEn: "Historical Gurdwaras", labelPa: "ਇਤਿਹਾਸਕ ਗੁਰਦੁਆਰੇ" },
  { id: "guru_journey", labelEn: "Guru Sahibaan Journeys", labelPa: "ਗੁਰੂ ਸਾਹਿਬਾਨ ਦੀਆਂ ਯਾਤਰਾਵਾਂ" },
  { id: "city", labelEn: "Cities & Settlements", labelPa: "ਇਤਿਹਾਸਕ ਸ਼ਹਿਰ ਅਤੇ ਨਗਰ" },
  { id: "event", labelEn: "Historical Events", labelPa: "ਇਤਿਹਾਸਕ ਘਟਨਾਵਾਂ" },
  { id: "misl_empire", labelEn: "Sikh Misls & Sarkar-e-Khalsa", labelPa: "ਸਿੱਖ ਮਿਸਲਾਂ ਅਤੇ ਸਰਕਾਰ-ਏ-ਖ਼ਾਲਸਾ" },
  { id: "manuscript", labelEn: "Linked Manuscripts", labelPa: "ਸੰਬੰਧਿਤ ਹੱਥ-ਲਿਖਤ ਬੀੜਾਂ" },
];

export interface AtlasCitationRef {
  title: string;
  author: string;
  classification: "primary" | "secondary";
}

export interface HeritageAtlasLocation {
  id: string;
  nameEn: string;
  namePa: string;
  modernRegion: string;
  lat: number;
  lon: number;
  coordinatesPrecision: "exact_site" | "approximate_region";
  period: Exclude<HistoricalPeriodId, "all">;
  yearLabel: string;
  categories: Exclude<AtlasCategory, "all">[];
  summary: string;
  keyFigures: string[];
  linkedManuscripts: string[];
  timelineEventId?: string;
  disputedNote?: string;
  citations: AtlasCitationRef[];
}

export interface AtlasJourneyRoute {
  id: string;
  nameEn: string;
  namePa: string;
  period: Exclude<HistoricalPeriodId, "all">;
  precision: "approximate_scholarly" | "disputed_route";
  precisionNote: string;
  pointIds: string[];
  citation: string;
}

export const HERITAGE_ATLAS_LOCATIONS: HeritageAtlasLocation[] = [
  {
    id: "loc-nankana",
    nameEn: "Nankana Sahib (Rai Bhoi Di Talwandi)",
    namePa: "ਨਨਕਾਣਾ ਸਾਹਿਬ",
    modernRegion: "Punjab, Pakistan",
    lat: 31.4504,
    lon: 73.7065,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1469 CE",
    categories: ["gurdwara", "guru_journey", "city"],
    summary:
      "Birthplace of Sri Guru Nanak Dev Ji (Janam Asthan) and site of the 1921 Saka Nankana Sahib reform sacrifice during the Gurdwara Reform Movement.",
    keyFigures: ["Guru Nanak Dev Ji", "Bebe Nanaki Ji", "Rai Bular Bhatti"],
    linkedManuscripts: ["Puratan Janamsakhi Traditions"],
    timelineEventId: "ev-1469-nanak",
    citations: [
      {
        title: "Janamsakhi Parampara",
        author: "Prof. Kirpal Singh",
        classification: "secondary",
      },
      {
        title: "Vaar 1 (Guru Nanak Avatar)",
        author: "Bhai Gurdas Ji",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-sultanpur",
    nameEn: "Sultanpur Lodhi (Gurdwara Ber Sahib)",
    namePa: "ਸੁਲਤਾਨਪੁਰ ਲੋਧੀ",
    modernRegion: "Kapurthala District, Punjab, India",
    lat: 31.2148,
    lon: 75.1959,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "c. 1490–1500 CE",
    categories: ["gurdwara", "guru_journey", "city"],
    summary:
      "Settlement on the Kali Bein rivulet where Guru Nanak Dev Ji worked at Nawab Daulat Khan Lodhi's Modikhana and articulated Mool Mantar following immersion in the Bein.",
    keyFigures: ["Guru Nanak Dev Ji", "Bhai Mardana Ji", "Bebe Nanaki Ji"],
    linkedManuscripts: ["Mool Mantar Codex Traditions"],
    citations: [
      {
        title: "Mahan Kosh (Entry: ਸੁਲਤਾਨਪੁਰ)",
        author: "Bhai Kahn Singh Nabha",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-kartarpur-ravi",
    nameEn: "Kartarpur Sahib (Ravi Bank)",
    namePa: "ਕਰਤਾਰਪੁਰ ਸਾਹਿਬ (ਰਾਵੀ)",
    modernRegion: "Narowal District, Punjab, Pakistan",
    lat: 32.0947,
    lon: 75.0258,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "c. 1521–1539 CE",
    categories: ["gurdwara", "guru_journey", "city", "manuscript"],
    summary:
      "Egalitarian farming settlement established by Guru Nanak Dev Ji after His Udasis, institutionalising Pangat, Sangat, and the compilation of early Gurbani pothis before passing Guruship to Guru Angad Dev Ji.",
    keyFigures: ["Guru Nanak Dev Ji", "Guru Angad Dev Ji", "Mata Sulakhani Ji", "Bhai Mardana Ji"],
    linkedManuscripts: ["Kartarpur Pothi Tradition (as attested in Janamsakhis)"],
    timelineEventId: "ev-1521-kartarpur",
    disputedNote:
      "Historians differ on whether Kartarpur was founded in 1504 or 1521/22 CE following the western Udasi; 1521–1522 CE aligns with the later Pothi chroniclers.",
    citations: [
      {
        title: "Vaar 1, Pauri 38",
        author: "Bhai Gurdas Ji",
        classification: "primary",
      },
      {
        title: "Guru Nanak and the Sikh Religion",
        author: "W.H. McLeod",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-goindwal",
    nameEn: "Goindwal Sahib (Baoli Sahib)",
    namePa: "ਗੋਇੰਦਵਾਲ ਸਾਹਿਬ",
    modernRegion: "Tarn Taran District, Punjab, India",
    lat: 31.3746,
    lon: 75.1523,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1552–1574 CE",
    categories: ["gurdwara", "city", "manuscript"],
    summary:
      "Civic centre developed under Guru Amar Das Ji featuring the 84-step Baoli open to all castes and the preparation of the four Goindwal Pothis (compiled c. 1570–1572 CE by Baba Mohan Ji and Sahansar Ram).",
    keyFigures: ["Guru Amar Das Ji", "Mata Khivi Ji", "Bibi Bhani Ji", "Baba Mohan Ji"],
    linkedManuscripts: ["Goindwal (Mohan) Pothis"],
    citations: [
      {
        title: "Goindwal Pothis: Earliest Extant Source of Sikh Canon",
        author: "Gurinder Singh Mann",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-amritsar",
    nameEn: "Sri Amritsar (Harmandir Sahib & Akal Takht)",
    namePa: "ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ (ਦਰਬਾਰ ਸਾਹਿਬ)",
    modernRegion: "Amritsar District, Punjab, India",
    lat: 31.62,
    lon: 74.8765,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1577–1606 CE / 1761–1839 CE",
    categories: ["gurdwara", "city", "event", "misl_empire", "manuscript"],
    summary:
      "Founded as Ramdaspur (Chak Ram Das) by Guru Ram Das Ji; site of Sri Harmandir Sahib and installation of the Adi Granth (1604 CE), establishment of Sri Akal Takht Sahib (1606/1609 CE), Bhangi/Ahluwalia Misl stewardship, and Maharaja Ranjit Singh's gilt marble restoration.",
    keyFigures: ["Guru Ram Das Ji", "Guru Arjan Dev Ji", "Bhai Gurdas Ji", "Baba Buddha Ji", "Guru Hargobind Sahib Ji"],
    linkedManuscripts: ["1604 Adi Granth Installation", "Kartarpur Bir Tradition"],
    timelineEventId: "ev-1604-adigranth",
    citations: [
      {
        title: "Sri Guru Granth Sahib Ji (Installation Record)",
        author: "Compiled by Guru Arjan Dev Ji; scribed by Bhai Gurdas Ji",
        classification: "primary",
      },
      {
        title: "Amritsar: Mrs. Gandhi's Last Battle / The Sikhs",
        author: "J.S. Grewal (The Sikhs of the Punjab)",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-tarn-taran",
    nameEn: "Sri Tarn Taran Sahib",
    namePa: "ਸ੍ਰੀ ਤਰਨਤਾਰਨ ਸਾਹਿਬ",
    modernRegion: "Tarn Taran District, Punjab, India",
    lat: 31.4517,
    lon: 74.9261,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1590 CE",
    categories: ["gurdwara", "city", "misl_empire"],
    summary:
      "Founded by Guru Arjan Dev Ji in the Majha tract with the largest sacred sarovar in Sikh architecture, later serving as a pivotal centre for Dal Khalsa bands in the 18th century.",
    keyFigures: ["Guru Arjan Dev Ji", "Baba Deep Singh Ji"],
    linkedManuscripts: ["Majha Manuscript Recensions"],
    citations: [
      {
        title: "Mahan Kosh (Entry: ਤਰਨਤਾਰਨ)",
        author: "Bhai Kahn Singh Nabha",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-kartarpur-doaba",
    nameEn: "Kartarpur (Jalandhar Doab)",
    namePa: "ਕਰਤਾਰਪੁਰ (ਦੁਆਬਾ)",
    modernRegion: "Jalandhar District, Punjab, India",
    lat: 31.4404,
    lon: 75.4958,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1594 CE / 1604 Codex Stewardship",
    categories: ["city", "manuscript"],
    summary:
      "Doaba settlement founded by Guru Arjan Dev Ji where the historic 1604 CE Kartarpur Bir manuscript came into the custody of the Sodhi custodians following Dhir Mal.",
    keyFigures: ["Guru Arjan Dev Ji", "Bhai Gurdas Ji"],
    linkedManuscripts: ["Kartarpur Bir (1604 CE Pothi/Bir)"],
    timelineEventId: "ev-1604-adigranth",
    disputedNote:
      "Codicological debate persists among manuscript scholars regarding specific foliation alterations and later marginalia in the extant Kartarpur volume.",
    citations: [
      {
        title: "The Making of Sikh Scripture",
        author: "Gurinder Singh Mann",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-lahore",
    nameEn: "Lahore (Gurdwara Dera Sahib & Citadel)",
    namePa: "ਲਾਹੌਰ (ਡੇਰਾ ਸਾਹਿਬ ਤੇ ਕਿਲ੍ਹਾ)",
    modernRegion: "Lahore, Punjab, Pakistan",
    lat: 31.5882,
    lon: 74.3125,
    coordinatesPrecision: "exact_site",
    period: "sikh_empire",
    yearLabel: "1606 CE / 1799–1849 CE",
    categories: ["gurdwara", "city", "event", "misl_empire", "manuscript"],
    summary:
      "Birthplace of Guru Ram Das Ji (Chuna Mandi), site of Guru Arjan Dev Ji's martyrdom (1606 CE), Shahidi Ganj martyrs, and later the imperial capital of Maharaja Ranjit Singh's Sarkar-e-Khalsa (1799–1849 CE).",
    keyFigures: ["Guru Ram Das Ji", "Guru Arjan Dev Ji", "Bhai Mani Singh Ji", "Maharaja Ranjit Singh", "Mai Nakain"],
    linkedManuscripts: ["Lahore Darbar Court Chronicles (Umdat-ut-Tawarikh)"],
    timelineEventId: "ev-1799-lahore",
    citations: [
      {
        title: "Umdat-ut-Tawarikh",
        author: "Sohan Lal Suri (Lahore Darbar Chronicler)",
        classification: "primary",
      },
      {
        title: "Tuzuk-i-Jahangiri",
        author: "Emperor Jahangir (1606 Entry)",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-panja-sahib",
    nameEn: "Gurdwara Sri Panja Sahib (Hasan Abdal)",
    namePa: "ਸ੍ਰੀ ਪੰਜਾ ਸਾਹਿਬ (ਹਸਨ ਅਬਦਾਲ)",
    modernRegion: "Attock District, Punjab, Pakistan",
    lat: 33.8195,
    lon: 72.6878,
    coordinatesPrecision: "exact_site",
    period: "reform_era",
    yearLabel: "c. 1521 CE / 1922 CE",
    categories: ["gurdwara", "guru_journey", "event"],
    summary:
      "Associated in Janamsakhi accounts with Guru Nanak Dev Ji's northwestern Udasi and Bhai Mardana Ji, and site of the peaceful 1922 railway confrontation during the Gurdwara Reform Movement.",
    keyFigures: ["Guru Nanak Dev Ji", "Bhai Mardana Ji", "Bhai Karam Singh Ji"],
    linkedManuscripts: ["Puratan Janamsakhi Narratives"],
    citations: [
      {
        title: "The Akali Movement",
        author: "Mohinder Singh",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-anandpur",
    nameEn: "Sri Anandpur Sahib (Kesgarh Sahib)",
    namePa: "ਸ੍ਰੀ ਅਨੰਦਪੁਰ ਸਾਹਿਬ",
    modernRegion: "Rupnagar District, Punjab, India",
    lat: 31.2356,
    lon: 76.4988,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1665–1705 CE (Vaisakhi 1699)",
    categories: ["gurdwara", "city", "event", "manuscript"],
    summary:
      "Founded as Chak Nanaki by Guru Tegh Bahadur Ji in 1665 CE; flourishing literary and martial court of Guru Gobind Singh Ji and birthplace of the Khalsa Order (Vaisakhi 1699) at Takht Sri Kesgarh Sahib.",
    keyFigures: ["Guru Tegh Bahadur Ji", "Guru Gobind Singh Ji", "Mata Gujri Ji", "Panj Pyare", "Bhai Nand Lal Ji"],
    linkedManuscripts: ["Anandpur Darbar Poetic Anthologies", "Early Dasam Granth Pothis"],
    timelineEventId: "ev-1699-khalsa",
    disputedNote:
      "Scholarly debate examines March 30, 1699 vs. March 29, 1699 for Vaisakhi calendar conversion across Bikrami/Julian transitions.",
    citations: [
      {
        title: "Sri Gur Sobha",
        author: "Kavi Sainapati (c. 1711 CE)",
        classification: "primary",
      },
      {
        title: "Zindaginama / Diwan-i-Goya",
        author: "Bhai Nand Lal Goya",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-paonta",
    nameEn: "Paonta Sahib",
    namePa: "ਪਾਉਂਟਾ ਸਾਹਿਬ",
    modernRegion: "Sirmaur District, Himachal Pradesh, India",
    lat: 30.4384,
    lon: 77.624,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1685–1688 CE",
    categories: ["gurdwara", "guru_journey", "manuscript"],
    summary:
      "Yamuna bank retreat where Guru Gobind Singh Ji convened 52 court poets (Kavi Darbar), composed Jaap Sahib, Akal Ustat & Bachittar Natak sections, and defeated Hill Rajas at the Battle of Bhangani (1688).",
    keyFigures: ["Guru Gobind Singh Ji", "Pir Budhu Shah", "Bhai Nand Lal Ji"],
    linkedManuscripts: ["Anandpur/Paonta Vidyadhar Kavi Works"],
    citations: [
      {
        title: "Bachittar Natak",
        author: "Sri Dasam Granth Tradition",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-chamkaur",
    nameEn: "Chamkaur Sahib (Garhi Sahib)",
    namePa: "ਚਮਕੌਰ ਸਾਹਿਬ",
    modernRegion: "Rupnagar District, Punjab, India",
    lat: 30.8931,
    lon: 76.4052,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "December 1704 / 1705 CE",
    categories: ["gurdwara", "guru_journey", "event"],
    summary:
      "Mud fortress where Guru Gobind Singh Ji, Elder Sahibzade Baba Ajit Singh & Baba Jujhar Singh, and 40 Khalsa warriors defended against an overwhelmingly larger Mughal-Hill coalition.",
    keyFigures: ["Guru Gobind Singh Ji", "Sahibzada Ajit Singh Ji", "Sahibzada Jujhar Singh Ji"],
    linkedManuscripts: ["Zafarnamah Context Records"],
    disputedNote:
      "Chronological scholarship compares December 1704 CE vs. December 1705 CE for the evacuation of Anandpur and Battle of Chamkaur.",
    citations: [
      {
        title: "Zafarnamah (Epistle of Victory)",
        author: "Guru Gobind Singh Ji (to Aurangzeb, c. 1705 CE)",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-sirhind",
    nameEn: "Fatehgarh Sahib (Sirhind)",
    namePa: "ਫ਼ਤਿਹਗੜ੍ਹ ਸਾਹਿਬ (ਸਰਹਿੰਦ)",
    modernRegion: "Fatehgarh Sahib District, Punjab, India",
    lat: 30.6435,
    lon: 76.3849,
    coordinatesPrecision: "exact_site",
    period: "misl_era",
    yearLabel: "1704/05 CE & 1710 CE",
    categories: ["gurdwara", "event", "misl_empire"],
    summary:
      "Site of the martyrdom of Younger Sahibzade Baba Zorawar Singh & Baba Fateh Singh and Mata Gujri Ji; later captured by Baba Banda Singh Bahadur after Chappar Chiri (1710 CE) and Ahluwalia/Dal Khalsa forces in 1764 CE.",
    keyFigures: ["Sahibzada Zorawar Singh Ji", "Sahibzada Fateh Singh Ji", "Mata Gujri Ji", "Baba Banda Singh Bahadur"],
    linkedManuscripts: ["Prachin Panth Prakash Accounts"],
    timelineEventId: "ev-1710-sirhind",
    citations: [
      {
        title: "Prachin Panth Prakash",
        author: "Rattan Singh Bhangu (1841 CE)",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-muktsar",
    nameEn: "Sri Muktsar Sahib (Khidrana)",
    namePa: "ਸ੍ਰੀ ਮੁਕਤਸਰ ਸਾਹਿਬ (ਖਿਦਰਾਣਾ)",
    modernRegion: "Muktsar District, Punjab, India",
    lat: 30.4762,
    lon: 74.5122,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1705 CE (40 Mukte & Mai Bhago)",
    categories: ["gurdwara", "guru_journey", "event"],
    summary:
      "Historically Khidrana Dhab, where Mai Bhago and the Forty Liberated Ones (Chali Mukte) under Bhai Mahan Singh stood against pursuing Sirhind forces, earning reconciliation with Guru Gobind Singh Ji.",
    keyFigures: ["Mai Bhago Ji", "Bhai Mahan Singh", "Guru Gobind Singh Ji"],
    linkedManuscripts: ["Bhatt Vahis & Malwa Chronicles"],
    citations: [
      {
        title: "Guru Kian Sakhian",
        author: "Sarup Singh Kaushish (Bhatt Vahi Tradition)",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-damdama",
    nameEn: "Takht Sri Damdama Sahib (Talwandi Sabo)",
    namePa: "ਤਖ਼ਤ ਸ੍ਰੀ ਦਮਦਮਾ ਸਾਹਿਬ",
    modernRegion: "Bathinda District, Punjab, India",
    lat: 29.9854,
    lon: 75.0762,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1705–1706 CE",
    categories: ["gurdwara", "guru_journey", "manuscript"],
    summary:
      "Known as Guru Ki Kashi; here Guru Gobind Singh Ji dictated the Damdama Recension of Sri Guru Granth Sahib Ji (incorporating Guru Tegh Bahadur Ji's Bani) scribed by Bhai Mani Singh Ji, assisted by Baba Deep Singh Ji.",
    keyFigures: ["Guru Gobind Singh Ji", "Bhai Mani Singh Ji", "Baba Deep Singh Ji"],
    linkedManuscripts: ["Damdama Bir Recension (1706 CE)"],
    timelineEventId: "ev-1706-damdama",
    citations: [
      {
        title: "The Making of Sikh Scripture",
        author: "Gurinder Singh Mann",
        classification: "secondary",
      },
    ],
  },
  {
    id: "loc-patna",
    nameEn: "Takht Sri Patna Sahib",
    namePa: "ਤਖ਼ਤ ਸ੍ਰੀ ਪਟਨਾ ਸਾਹਿਬ",
    modernRegion: "Patna, Bihar, India",
    lat: 25.5955,
    lon: 85.2287,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1666 CE (Also visited 1509 CE)",
    categories: ["gurdwara", "guru_journey", "city", "manuscript"],
    summary:
      "Eastern Sangats established along Guru Nanak Dev Ji's eastern Udasi and Guru Tegh Bahadur Ji's eastern journey; birthplace of Sri Guru Gobind Singh Ji (1666 CE) holding early Hukamnamas and manuscripts.",
    keyFigures: ["Guru Gobind Singh Ji", "Mata Gujri Ji", "Guru Tegh Bahadur Ji"],
    linkedManuscripts: ["Patna Sahib Hukamnama & Bir Holdings"],
    citations: [
      {
        title: "Hukamname: Guru Sahiban, Mata Sahiban",
        author: "Ganda Singh (Ed., Punjabi University Patiala)",
        classification: "primary",
      },
    ],
  },
  {
    id: "loc-nanded",
    nameEn: "Takht Sachkhand Sri Hazur Sahib (Nanded)",
    namePa: "ਤਖ਼ਤ ਸ੍ਰੀ ਹਜ਼ੂਰ ਸਾਹਿਬ (ਨਾਂਦੇੜ)",
    modernRegion: "Nanded, Maharashtra, India",
    lat: 19.1494,
    lon: 77.3193,
    coordinatesPrecision: "exact_site",
    period: "guru_period",
    yearLabel: "1708 CE",
    categories: ["gurdwara", "guru_journey", "event", "manuscript"],
    summary:
      "Bank of the Godavari River where Guru Gobind Singh Ji vested eternal Guruship in Sri Guru Granth Sahib Ji (Guru Maneyo Granth, 1708 CE) and commissioned Baba Banda Singh Bahadur north to Punjab.",
    keyFigures: ["Guru Gobind Singh Ji", "Baba Banda Singh Bahadur"],
    linkedManuscripts: ["Nanded / Dakhan Recension Traditions"],
    timelineEventId: "ev-1708-nanded",
    citations: [
      {
        title: "Sri Gur Sobha (Ch. 18)",
        author: "Kavi Sainapati (c. 1711 CE)",
        classification: "primary",
      },
      {
        title: "Panjab Chronicles & Persian Akhbarat",
        author: "J.S. Grewal & Irfan Habib",
        classification: "secondary",
      },
    ],
  },
];

export const ATLAS_JOURNEY_ROUTES: AtlasJourneyRoute[] = [
  {
    id: "route-udasi-east",
    nameEn: "Approximate First / Eastern Udasi Corridor (c. 1500–1510 CE)",
    namePa: "ਪਹਿਲੀ / ਪੂਰਬੀ ਉਦਾਸੀ ਮਾਰਗ (ਅਨੁਮਾਨਤ)",
    period: "guru_period",
    precision: "disputed_route",
    precisionNote:
      "Schematic representation linking well-documented Sangats (Sultanpur Lodhi -> Panipat/Delhi region -> Patna -> Eastern Sangats). Exact sequences & detours across Puratan, Meharban, and Bala Janamsakhis differ.",
    pointIds: ["loc-nankana", "loc-sultanpur", "loc-patna"],
    citation: "Prof. Kirpal Singh, Janamsakhi Parampara; W.H. McLeod, Guru Nanak and the Sikh Religion",
  },
  {
    id: "route-anandpur-damdama-nanded",
    nameEn: "Guru Gobind Singh Ji Journey: Anandpur -> Damdama -> Nanded (1705–1708 CE)",
    namePa: "ਸ੍ਰੀ ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ ਯਾਤਰਾ: ਅਨੰਦਪੁਰ ਤੋਂ ਨਾਂਦੇੜ",
    period: "guru_period",
    precision: "approximate_scholarly",
    precisionNote:
      "Straight schematic segments between historically verified halting places (Anandpur -> Chamkaur -> Muktsar -> Damdama Sahib -> Rajasthan/Baghaur/Burhanpur corridor -> Nanded); intermediate stops omitted for visual clarity.",
    pointIds: ["loc-anandpur", "loc-chamkaur", "loc-muktsar", "loc-damdama", "loc-nanded"],
    citation: "Kavi Sainapati, Sri Gur Sobha; Bhatt Vahis / Guru Kian Sakhian",
  },
];
