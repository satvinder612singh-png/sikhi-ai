/**
 * Structured, referenced Sikh Knowledge Graph connecting verified entities across
 * Guru Sahibaan, historical personalities, events, geographical locations, Gurdwaras,
 * Granths/manuscripts, academic publications, Gurbani vocabulary, and exhibitions.
 *
 * Epistemological discipline:
 * - Every edge carries an explicit primary or secondary source citation.
 * - Established historical consensus is tagged `status: "verified"`.
 * - Chronological, scribal, or itinerary debates attested in Sikh historiography
 *   are tagged `status: "disputed"` with an explicit `disputeNote`.
 * - Zero fabricated or speculative historical connections.
 */

export type KnowledgeNodeType =
  | "guru"
  | "personality"
  | "event"
  | "location"
  | "gurdwara"
  | "manuscript"
  | "publication"
  | "vocabulary"
  | "exhibition";

export type KnowledgeEdgeStatus = "verified" | "disputed";

export interface KnowledgeNode {
  id: string;
  type: KnowledgeNodeType;
  labelEn: string;
  labelPa: string;
  eraOrDate?: string;
  summary: string;
  primaryCitation: string;
  href: string;
  sectionLabel: string;
  tags: string[];
}

export interface KnowledgeEdge {
  id: string;
  sourceId: string;
  targetId: string;
  predicate: string;
  status: KnowledgeEdgeStatus;
  citation: string;
  disputeNote?: string;
}

export const KNOWLEDGE_NODE_META: Record<
  KnowledgeNodeType,
  { labelEn: string; labelPa: string; colorHex: string }
> = {
  guru: { labelEn: "Guru Sahibaan", labelPa: "ਗੁਰੂ ਸਾਹਿਬਾਨ", colorHex: "#C59B27" },
  personality: { labelEn: "Personalities", labelPa: "ਇਤਿਹਾਸਕ ਸ਼ਖ਼ਸੀਅਤਾਂ", colorHex: "#D97706" },
  event: { labelEn: "Events", labelPa: "ਇਤਿਹਾਸਕ ਘਟਨਾਵਾਂ", colorHex: "#2563EB" },
  location: { labelEn: "Locations", labelPa: "ਇਤਿਹਾਸਕ ਅਸਥਾਨ", colorHex: "#0D9488" },
  gurdwara: { labelEn: "Gurdwaras", labelPa: "ਗੁਰਦੁਆਰੇ", colorHex: "#059669" },
  manuscript: { labelEn: "Granths & Manuscripts", labelPa: "ਗ੍ਰੰਥ ਅਤੇ ਬੀੜਾਂ", colorHex: "#7C3AED" },
  publication: { labelEn: "Academic Publications", labelPa: "ਅਕਾਦਮਿਕ ਪ੍ਰਕਾਸ਼ਨ", colorHex: "#4F46E5" },
  vocabulary: { labelEn: "Gurbani Vocabulary", labelPa: "ਗੁਰਬਾਣੀ ਸ਼ਬਦਾਵਲੀ", colorHex: "#DB2777" },
  exhibition: { labelEn: "Heritage Exhibitions", labelPa: "ਵਿਰਾਸਤੀ ਪ੍ਰਦਰਸ਼ਨੀਆਂ", colorHex: "#B45309" },
};

export const KNOWLEDGE_NODES: KnowledgeNode[] = [
  // Guru Sahibaan
  {
    id: "guru-nanak",
    type: "guru",
    labelEn: "Sri Guru Nanak Dev Ji",
    labelPa: "ਸ੍ਰੀ ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ",
    eraOrDate: "1469–1539 CE",
    summary:
      "Founder of the Sikh faith; revealed Mool Mantar, taught Naam Japna, Kirat Karni, and Vand Chhakna, and founded Kartarpur.",
    primaryCitation: "Bhai Gurdas Ji, Vaar 1; Sri Guru Granth Sahib Ji (Japji Sahib)",
    href: "/foundations",
    sectionLabel: "Foundations of Sikhi",
    tags: ["guru", "nanak", "kartarpur", "japji", "mool-mantar"],
  },
  {
    id: "guru-angad",
    type: "guru",
    labelEn: "Sri Guru Angad Dev Ji",
    labelPa: "ਸ੍ਰੀ ਗੁਰੂ ਅੰਗਦ ਦੇਵ ਜੀ",
    eraOrDate: "1504–1552 CE",
    summary:
      "Second Sikh Guru; standardised the Gurmukhi script at Khadur Sahib and expanded Guru Ka Langar alongside Mata Khivi Ji.",
    primaryCitation: "Sri Guru Granth Sahib Ji, Ang 967 (Ramkali Ki Vaar)",
    href: "/gurmukhi",
    sectionLabel: "Gurmukhi Academy",
    tags: ["guru", "angad", "gurmukhi", "khadur-sahib"],
  },
  {
    id: "guru-arjan",
    type: "guru",
    labelEn: "Sri Guru Arjan Dev Ji",
    labelPa: "ਸ੍ਰੀ ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    eraOrDate: "1563–1606 CE",
    summary:
      "Fifth Sikh Guru; compiled the Adi Granth (Kartarpur Bir, 1604 CE), completed Sri Harmandir Sahib, and achieved martyrdom in Lahore.",
    primaryCitation: "Kartarpur Pothi Colophon (1604 CE); Tuzuk-i-Jahangiri",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["guru", "arjan", "adi-granth", "amritsar", "martyrdom"],
  },
  {
    id: "guru-hargobind",
    type: "guru",
    labelEn: "Sri Guru Hargobind Sahib Ji",
    labelPa: "ਸ੍ਰੀ ਗੁਰੂ ਹਰਿਗੋਬਿੰਦ ਸਾਹਿਬ ਜੀ",
    eraOrDate: "1595–1644 CE",
    summary:
      "Sixth Sikh Guru; articulated Miri-Piri sovereignty and established Sri Akal Takht Sahib opposite Sri Harmandir Sahib.",
    primaryCitation: "Dabistan-i-Mazahib (c. 1645); Bhai Gurdas Ji, Vaar 26",
    href: "/foundations",
    sectionLabel: "Foundations of Sikhi",
    tags: ["guru", "hargobind", "miri-piri", "akal-takht"],
  },
  {
    id: "guru-tegh-bahadur",
    type: "guru",
    labelEn: "Sri Guru Tegh Bahadur Ji",
    labelPa: "ਸ੍ਰੀ ਗੁਰੂ ਤੇਗ਼ ਬਹਾਦਰ ਜੀ",
    eraOrDate: "1621–1675 CE",
    summary:
      "Ninth Sikh Guru; composed 115 Sabads/Saloks later incorporated into Damdama Bir and laid down his life in Delhi for freedom of conscience.",
    primaryCitation: "SGGS Salok Mahalla 9 (Ang 1426); Bhat Vahis",
    href: "/granths?ang=1426",
    sectionLabel: "Granths Library",
    tags: ["guru", "tegh-bahadur", "delhi", "martyrdom"],
  },
  {
    id: "guru-gobind-singh",
    type: "guru",
    labelEn: "Sri Guru Gobind Singh Ji",
    labelPa: "ਸ੍ਰੀ ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    eraOrDate: "1666–1708 CE",
    summary:
      "Tenth Sikh Guru; revealed the Khalsa in 1699 at Anandpur Sahib, oversaw Damdama Bir (1706), and vested eternal Guruship in Sri Guru Granth Sahib Ji (1708).",
    primaryCitation: "Kavi Sainapati, Sri Gur Sobha (c. 1711 CE); Hukamnamas",
    href: "/foundations",
    sectionLabel: "Foundations of Sikhi",
    tags: ["guru", "gobind-singh", "khalsa", "anandpur", "nanded"],
  },

  // Historical Personalities
  {
    id: "pers-bhai-gurdas",
    type: "personality",
    labelEn: "Bhai Gurdas Ji",
    labelPa: "ਭਾਈ ਗੁਰਦਾਸ ਜੀ",
    eraOrDate: "c. 1551–1636 CE",
    summary:
      "Preeminent Sikh exegete and primary scribe of the 1604 Adi Granth (Kartarpur Bir); author of 40 Vaars foundational to Sikh historiography.",
    primaryCitation: "Vaar 1 & Vaar 26; Kartarpur Bir Scribal Tradition",
    href: "/sources",
    sectionLabel: "Historical Sources",
    tags: ["scribe", "vaaran", "adi-granth", "exegesis"],
  },
  {
    id: "pers-mata-khivi",
    type: "personality",
    labelEn: "Mata Khivi Ji",
    labelPa: "ਮਾਤਾ ਖੀਵੀ ਜੀ",
    eraOrDate: "1506–1582 CE",
    summary:
      "Administrator of Guru Ka Langar at Khadur Sahib celebrated by name in Sri Guru Granth Sahib Ji (Ang 967).",
    primaryCitation: "Sri Guru Granth Sahib Ji, Ang 967 (Balwand & Satta)",
    href: "/matriarchs",
    sectionLabel: "Sikh Matriarchs",
    tags: ["matriarch", "langar", "seva", "khadur-sahib"],
  },
  {
    id: "pers-mai-bhago",
    type: "personality",
    labelEn: "Mai Bhago Ji (Mata Bhag Kaur)",
    labelPa: "ਮਾਈ ਭਾਗੋ ਜੀ",
    eraOrDate: "c. 1666–1708 CE",
    summary:
      "Rallied the Chali Mukte (Forty Liberated Ones) at Khidrane Di Dhab (Muktsar Sahib) in 1705 CE.",
    primaryCitation: "Ardas Panthic Remembrance; Bhat Vahi / Guru Kian Sakhian",
    href: "/matriarchs",
    sectionLabel: "Sikh Matriarchs",
    tags: ["matriarch", "muktsar", "chali-mukte", "khalsa"],
  },
  {
    id: "pers-bhai-mani-singh",
    type: "personality",
    labelEn: "Bhai Mani Singh Ji",
    labelPa: "ਭਾਈ ਮਨੀ ਸਿੰਘ ਜੀ",
    eraOrDate: "1644–1737/38 CE",
    summary:
      "Scribe of the Damdama Sahib recension under Guru Gobind Singh Ji and Head Granthi of Sri Harmandir Sahib until martyrdom in Lahore.",
    primaryCitation: "Rattan Singh Bhangu, Prachin Panth Prakash; Damdama Tradition",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["scribe", "damdama-bir", "shaheed", "harmandir"],
  },
  {
    id: "pers-kahn-singh-nabha",
    type: "personality",
    labelEn: "Bhai Kahn Singh Nabha",
    labelPa: "ਭਾਈ ਕਾਨ੍ਹ ਸਿੰਘ ਨਾਭਾ",
    eraOrDate: "1861–1938 CE",
    summary:
      "Singh Sabha lexicographer and scholar whose four-volume Gurshabad Ratnakar Mahan Kosh (1930) anchors modern Gurbani lexicography.",
    primaryCitation: "Gurshabad Ratnakar Mahan Kosh (Patiala State Press, 1930)",
    href: "/dictionary",
    sectionLabel: "Gurbani Dictionary",
    tags: ["lexicography", "mahan-kosh", "singh-sabha"],
  },

  // Historical Events
  {
    id: "event-kartarpur-1521",
    type: "event",
    labelEn: "Settlement of Kartarpur (Ravi Bank)",
    labelPa: "ਕਰਤਾਰਪੁਰ ਸਾਹਿਬ ਦੀ ਸਥਾਪਨਾ",
    eraOrDate: "c. 1521–1539 CE",
    summary:
      "Institutionalisation of Pangat, Sangat, congregational Kirtan, and honest agricultural labour along the Ravi River.",
    primaryCitation: "Bhai Gurdas Ji, Vaar 1 (Pauri 38); J. S. Grewal (1969)",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["kartarpur", "sangat", "pangat", "kirat"],
  },
  {
    id: "event-adi-granth-1604",
    type: "event",
    labelEn: "Compilation & Installation of Adi Granth (1604)",
    labelPa: "ਆਦਿ ਗ੍ਰੰਥ ਦਾ ਸੰਕਲਨ ਅਤੇ ਪ੍ਰਕਾਸ਼ (੧੬੦੪)",
    eraOrDate: "1604 CE",
    summary:
      "Guru Arjan Dev Ji compiled hymns across Raags with Bhai Gurdas Ji as scribe and Baba Buddha Ji as first Granthi at Sri Harmandir Sahib.",
    primaryCitation: "Kartarpur Pothi Colophon (Samvat 1661 / 1604 CE)",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["adi-granth", "1604", "amritsar", "kartarpur-bir"],
  },
  {
    id: "event-khalsa-1699",
    type: "event",
    labelEn: "Vaisakhi 1699 — Creation of the Khalsa",
    labelPa: "ਵਿਸਾਖੀ ੧੬੯੯ — ਖ਼ਾਲਸਾ ਪੰਥ ਦੀ ਸਾਜਨਾ",
    eraOrDate: "1699 CE",
    summary:
      "Guru Gobind Singh Ji initiated the Panj Pyare at Anandpur Sahib, forging a sovereign casteless order.",
    primaryCitation: "Kavi Sainapati, Sri Gur Sobha (c. 1711 CE)",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["khalsa", "1699", "anandpur", "panj-pyare"],
  },
  {
    id: "event-muktsar-1705",
    type: "event",
    labelEn: "Battle of Khidrane Di Dhab (Muktsar, 1705)",
    labelPa: "ਖਿਦਰਾਣੇ ਦੀ ਢਾਬ (ਮੁਕਤਸਰ, ੧੭੦੫)",
    eraOrDate: "1705 CE",
    summary:
      "Mai Bhago Ji and the Forty Liberated Ones stood in battle at Khidrana, earning Guru Gobind Singh Ji's blessing of Tuti Gandh.",
    primaryCitation: "Guru Kian Sakhian (Bhatt Vahi Tradition); Ardas",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["muktsar", "1705", "mai-bhago", "chali-mukte"],
  },
  {
    id: "event-nanded-1708",
    type: "event",
    labelEn: "Eternal Guruship of Sri Guru Granth Sahib Ji (1708)",
    labelPa: "ਗੁਰੂ ਮਾਨਿਓ ਗ੍ਰੰਥ (ਨਾਂਦੇੜ, ੧੭੦੮)",
    eraOrDate: "1708 CE",
    summary:
      "At Nanded on the Godavari, Guru Gobind Singh Ji vested perpetual spiritual authority in the Shabad Guru (Sri Guru Granth Sahib Ji).",
    primaryCitation: "Kavi Sainapati, Sri Gur Sobha (Ch. 18); Bhat Vahi Talauda",
    href: "/history",
    sectionLabel: "Sikh History Timeline",
    tags: ["nanded", "1708", "guruship", "sggs"],
  },

  // Geographical Locations & Historical Gurdwaras
  {
    id: "loc-kartarpur-ravi",
    type: "location",
    labelEn: "Kartarpur Sahib (River Ravi)",
    labelPa: "ਕਰਤਾਰਪੁਰ ਸਾਹਿਬ (ਰਾਵੀ)",
    eraOrDate: "16th Century CE – Present",
    summary:
      "Historical agrarian settlement founded by Guru Nanak Dev Ji on the western bank of the River Ravi (Narowal District).",
    primaryCitation: "Bhai Gurdas Ji, Vaar 1 (Pauri 38); Heritage Atlas",
    href: "/history?view=atlas&loc=loc-kartarpur-ravi",
    sectionLabel: "Heritage Atlas",
    tags: ["location", "ravi", "kartarpur", "nankana"],
  },
  {
    id: "gurd-harmandir-sahib",
    type: "gurdwara",
    labelEn: "Sri Harmandir Sahib & Sri Akal Takht Sahib",
    labelPa: "ਸ੍ਰੀ ਹਰਿਮੰਦਰ ਸਾਹਿਬ ਅਤੇ ਅਕਾਲ ਤਖ਼ਤ ਸਾਹਿਬ",
    eraOrDate: "1588–1609 CE – Present",
    summary:
      "Central Sikh spiritual and temporal seats in Amritsar; site of the 1604 Adi Granth installation and 1606–1609 Akal Takht establishment.",
    primaryCitation: "P. S. Arshi (1989); Gurdwara Gazette & Heritage Atlas",
    href: "/history?view=atlas&loc=loc-amritsar",
    sectionLabel: "Heritage Atlas",
    tags: ["gurdwara", "amritsar", "takht", "harmandir"],
  },
  {
    id: "gurd-anandpur-sahib",
    type: "gurdwara",
    labelEn: "Takht Sri Kesgarh Sahib (Anandpur Sahib)",
    labelPa: "ਤਖ਼ਤ ਸ੍ਰੀ ਕੇਸਗੜ੍ਹ ਸਾਹਿਬ (ਅਨੰਦਪੁਰ ਸਾਹਿਬ)",
    eraOrDate: "1665–1704 CE – Present",
    summary:
      "Founded as Chakk Nanaki in 1665 by Guru Tegh Bahadur Ji; site of Vaisakhi 1699 Khalsa revelation under Guru Gobind Singh Ji.",
    primaryCitation: "Kavi Sainapati, Sri Gur Sobha; Heritage Atlas",
    href: "/history?view=atlas&loc=loc-anandpur",
    sectionLabel: "Heritage Atlas",
    tags: ["gurdwara", "anandpur", "takht", "khalsa"],
  },
  {
    id: "gurd-damdama-sahib",
    type: "gurdwara",
    labelEn: "Takht Sri Damdama Sahib (Talwandi Sabo)",
    labelPa: "ਤਖ਼ਤ ਸ੍ਰੀ ਦਮਦਮਾ ਸਾਹਿਬ (ਤਲਵੰਡੀ ਸਾਬੋ)",
    eraOrDate: "1705–1706 CE – Present",
    summary:
      "Known as Guru Ki Kashi; centre of learning where the Damdama Bir recension of Sri Guru Granth Sahib Ji was prepared.",
    primaryCitation: "Gurinder Singh Mann, The Making of Sikh Scripture",
    href: "/history?view=atlas&loc=loc-damdama",
    sectionLabel: "Heritage Atlas",
    tags: ["gurdwara", "damdama", "takht", "scripture"],
  },
  {
    id: "gurd-hazur-sahib",
    type: "gurdwara",
    labelEn: "Takht Sachkhand Sri Hazur Sahib (Nanded)",
    labelPa: "ਤਖ਼ਤ ਸ੍ਰੀ ਹਜ਼ੂਰ ਸਾਹਿਬ (ਨਾਂਦੇੜ)",
    eraOrDate: "1708 CE – Present",
    summary:
      "Fifth Takht in Maharashtra marking Guru Gobind Singh Ji's conferral of perpetual Guruship on Sri Guru Granth Sahib Ji.",
    primaryCitation: "Kavi Sainapati, Sri Gur Sobha (Ch. 18); Heritage Atlas",
    href: "/history?view=atlas&loc=loc-nanded",
    sectionLabel: "Heritage Atlas",
    tags: ["gurdwara", "nanded", "takht"],
  },

  // Granths & Manuscripts
  {
    id: "ms-kartarpur-bir",
    type: "manuscript",
    labelEn: "Adi Granth / Kartarpur Bir (1604 CE)",
    labelPa: "ਆਦਿ ਗ੍ਰੰਥ / ਕਰਤਾਰਪੁਰੀ ਬੀੜ (੧੬੦੪)",
    eraOrDate: "1604 CE",
    summary:
      "Primary 1604 manuscript compiled by Guru Arjan Dev Ji and scribed predominantly by Bhai Gurdas Ji; structured across 31 classical Raags.",
    primaryCitation: "Kartarpur Pothi Colophon (Samvat 1661 / 1604 CE)",
    href: "/granths",
    sectionLabel: "Granths Library",
    tags: ["manuscript", "kartarpur-bir", "adi-granth", "1604"],
  },
  {
    id: "ms-damdama-bir",
    type: "manuscript",
    labelEn: "Damdama Bir — Canonical Sri Guru Granth Sahib Ji (1706)",
    labelPa: "ਦਮਦਮੀ ਬੀੜ — ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ (੧੭੦੬)",
    eraOrDate: "1705–1706 CE",
    summary:
      "Final canonical recension of Sri Guru Granth Sahib Ji (1,430 Angs) incorporating Guru Tegh Bahadur Ji's hymns at Damdama Sahib.",
    primaryCitation: "SGGS Canonical Text (Ang 1–1430); Gurinder Singh Mann (2001)",
    href: "/granths?ang=1",
    sectionLabel: "Granths Library",
    tags: ["manuscript", "damdama-bir", "sggs", "1430"],
  },
  {
    id: "ms-sri-gur-sobha",
    type: "manuscript",
    labelEn: "Sri Gur Sobha (Kavi Sainapati)",
    labelPa: "ਸ੍ਰੀ ਗੁਰ ਸੋਭਾ (ਕਵੀ ਸੈਨਾਪਤੀ)",
    eraOrDate: "c. 1711 CE",
    summary:
      "Near-contemporary court chronicle recounting Vaisakhi 1699 Khalsa initiation and the 1708 Nanded Guruship mandate.",
    primaryCitation: "Dr. Ganda Singh (ed.), Sri Gur Sobha (Punjabi University Patiala)",
    href: "/sources",
    sectionLabel: "Historical Sources",
    tags: ["manuscript", "chronicle", "sainapati", "khalsa"],
  },

  // Academic Publications
  {
    id: "pub-mahan-kosh",
    type: "publication",
    labelEn: "Gurshabad Ratnakar Mahan Kosh (1930)",
    labelPa: "ਗੁਰਸ਼ਬਦ ਰਤਨਾਕਰ ਮਹਾਨ ਕੋਸ਼ (੧੯੩੦)",
    eraOrDate: "1930 CE",
    summary:
      "Monumental four-volume Punjabi encyclopaedia and Gurbani lexicon authored by Bhai Kahn Singh Nabha.",
    primaryCitation: "Bhai Kahn Singh Nabha, Mahan Kosh (Patiala State Press, 1930)",
    href: "/dictionary",
    sectionLabel: "Gurbani Dictionary",
    tags: ["publication", "encyclopaedia", "mahan-kosh", "lexicon"],
  },
  {
    id: "pub-making-sikh-scripture",
    type: "publication",
    labelEn: "Scriptural Textual Scholarship & Sikh Research Studio",
    labelPa: "ਸਿੱਖ ਖੋਜ ਸਟੂਡੀਓ ਅਤੇ ਗ੍ਰੰਥ ਅਧਿਐਨ",
    eraOrDate: "2000–Present",
    summary:
      "Peer-reviewed manuscript comparisons (Kartarpur Bir, Goindwal Pothis, Damdama Bir) with Harvard/Chicago/MLA citation support.",
    primaryCitation: "Pashaura Singh (OUP, 2000); Gurinder Singh Mann (OUP, 2001)",
    href: "/research",
    sectionLabel: "Research Studio",
    tags: ["publication", "research", "manuscripts", "scholarship"],
  },

  // Gurbani Vocabulary
  {
    id: "vocab-ik-oankaar",
    type: "vocabulary",
    labelEn: "Ik Oankaar (ੴ)",
    labelPa: "ੴ (ਇੱਕ ਓਅੰਕਾਰ)",
    eraOrDate: "SGGS Ang 1 (Mool Mantar)",
    summary:
      "One Universal Creative Being; opens Mool Mantar proclaiming indivisible non-duality (advait) across Sri Guru Granth Sahib Ji.",
    primaryCitation: "SGGS Ang 1; Mahan Kosh entry 'ੴ'; Prof. Sahib Singh Darpan Vol. 1",
    href: "/dictionary",
    sectionLabel: "Gurbani Dictionary",
    tags: ["vocabulary", "mool-mantar", "ik-oankaar", "ang-1"],
  },
  {
    id: "vocab-naam-seva",
    type: "vocabulary",
    labelEn: "Naam & Seva (ਨਾਮੁ / ਸੇਵਾ)",
    labelPa: "ਨਾਮੁ ਅਤੇ ਸੇਵਾ",
    eraOrDate: "SGGS Ang 4, Ang 967",
    summary:
      "Immanent divine presence joined with selfless community service (Langar, Pangat, Sangat).",
    primaryCitation: "SGGS Ang 4 (Japji Pauri 19) & Ang 967; Prof. Sahib Singh",
    href: "/dictionary",
    sectionLabel: "Gurbani Dictionary",
    tags: ["vocabulary", "naam", "seva", "langar"],
  },

  // Heritage Exhibitions
  {
    id: "ex-kartarpur-folio",
    type: "exhibition",
    labelEn: "Illuminated SGGS Manuscript Folio (Exhibition)",
    labelPa: "ਸਜਾਵਟੀ ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਪੱਤਰਾ (ਪ੍ਰਦਰਸ਼ਨੀ)",
    eraOrDate: "18th–19th Century Folio",
    summary:
      "High-resolution illuminated Gurmukhi codex folio showing gold-leaf naqqashi marginalia; inspectable in the Digitisation Studio.",
    primaryCitation: "Wikimedia Commons • Historic Sikh Manuscripts Photographic Record",
    href: "/exhibitions",
    sectionLabel: "Digital Exhibitions",
    tags: ["exhibition", "folio", "naqqashi", "digitisation"],
  },
  {
    id: "ex-khalsa-1699",
    type: "exhibition",
    labelEn: "Establishment of the Khalsa (19th-c. Painting)",
    labelPa: "ਖ਼ਾਲਸਾ ਸਾਜਨਾ (੧੯ਵੀਂ ਸਦੀ ਚਿੱਤਰ ਪ੍ਰਦਰਸ਼ਨੀ)",
    eraOrDate: "c. 19th Century Painting",
    summary:
      "Museum Pahari/Sikh school depiction interpreting Vaisakhi 1699 alongside Kavi Sainapati's Sri Gur Sobha.",
    primaryCitation: "Public Domain Visual Archive; Kavi Sainapati, Sri Gur Sobha",
    href: "/exhibitions",
    sectionLabel: "Digital Exhibitions",
    tags: ["exhibition", "painting", "khalsa", "1699"],
  },
];

export const KNOWLEDGE_EDGES: KnowledgeEdge[] = [
  {
    id: "edge-nanak-kartarpur-loc",
    sourceId: "guru-nanak",
    targetId: "loc-kartarpur-ravi",
    predicate: "founded settlement",
    status: "verified",
    citation: "Bhai Gurdas Ji, Vaar 1 (Pauri 38); J. S. Grewal, Guru Nanak in History (1969)",
  },
  {
    id: "edge-nanak-kartarpur-event",
    sourceId: "guru-nanak",
    targetId: "event-kartarpur-1521",
    predicate: "established Pangat & Kirat",
    status: "disputed",
    citation: "Puratan Janamsakhi Traditions; W. H. McLeod, Guru Nanak and the Sikh Religion",
    disputeNote:
      "Historians agree Kartarpur was founded by Guru Nanak Dev Ji, but differ on whether settlement began in 1504 CE or c. 1521–1522 CE after the Udasis.",
  },
  {
    id: "edge-nanak-ik-oankaar",
    sourceId: "guru-nanak",
    targetId: "vocab-ik-oankaar",
    predicate: "revealed in Mool Mantar",
    status: "verified",
    citation: "Sri Guru Granth Sahib Ji, Ang 1 (Japji Sahib); Mahan Kosh entry 'ੴ'",
  },
  {
    id: "edge-nanak-angad",
    sourceId: "guru-nanak",
    targetId: "guru-angad",
    predicate: "conferred Guruship at Kartarpur",
    status: "verified",
    citation: "SGGS Ang 966–967 (Balwand & Satta); Bhai Gurdas Ji, Vaar 1 (Pauri 45)",
  },
  {
    id: "edge-angad-khivi",
    sourceId: "guru-angad",
    targetId: "pers-mata-khivi",
    predicate: "expanded Guru Ka Langar together",
    status: "verified",
    citation: "Sri Guru Granth Sahib Ji, Ang 967 (Ramkali Ki Vaar)",
  },
  {
    id: "edge-khivi-naam-seva",
    sourceId: "pers-mata-khivi",
    targetId: "vocab-naam-seva",
    predicate: "exemplified Seva & Langar",
    status: "verified",
    citation: "SGGS Ang 967; Prof. Sahib Singh, Sri Guru Granth Sahib Darpan",
  },
  {
    id: "edge-arjan-adi-granth",
    sourceId: "guru-arjan",
    targetId: "event-adi-granth-1604",
    predicate: "compiled in 1604 CE",
    status: "verified",
    citation: "Kartarpur Pothi Colophon (Samvat 1661 / 1604 CE); Pashaura Singh (2000)",
  },
  {
    id: "edge-gurdas-kartarpur-bir",
    sourceId: "pers-bhai-gurdas",
    targetId: "ms-kartarpur-bir",
    predicate: "primary scribe & folio debates",
    status: "disputed",
    citation: "Kartarpur Pothi Colophon; Pashaura Singh (2000); Gurinder Singh Mann (2001)",
    disputeNote:
      "While Bhai Gurdas Ji's primary scribal role in 1604 is consensus, modern textual scholars debate subtle hand-changes and marginal foliation layers within extant recensions.",
  },
  {
    id: "edge-adi-granth-harmandir",
    sourceId: "event-adi-granth-1604",
    targetId: "gurd-harmandir-sahib",
    predicate: "first Prakasha installation",
    status: "verified",
    citation: "Kartarpur Pothi Colophon; P. S. Arshi, The Golden Temple (1989)",
  },
  {
    id: "edge-hargobind-harmandir",
    sourceId: "guru-hargobind",
    targetId: "gurd-harmandir-sahib",
    predicate: "established Sri Akal Takht Sahib",
    status: "disputed",
    citation: "Dabistan-i-Mazahib (c. 1645); J. S. Grewal, The Sikhs of the Punjab",
    disputeNote:
      "Traditional chronicles place Akal Takht construction in 1606 CE and formal throne completion in 1609 CE; historians debate the exact three-year sequence.",
  },
  {
    id: "edge-tegh-bahadur-damdama-bir",
    sourceId: "guru-tegh-bahadur",
    targetId: "ms-damdama-bir",
    predicate: "Bani incorporated (115 Sabads/Saloks)",
    status: "verified",
    citation: "Sri Guru Granth Sahib Ji (Damdama Recension); Gurinder Singh Mann (2001)",
  },
  {
    id: "edge-gobind-khalsa-1699",
    sourceId: "guru-gobind-singh",
    targetId: "event-khalsa-1699",
    predicate: "initiated Panj Pyare",
    status: "verified",
    citation: "Kavi Sainapati, Sri Gur Sobha (c. 1711 CE); Hukamnamas",
  },
  {
    id: "edge-khalsa-1699-anandpur",
    sourceId: "event-khalsa-1699",
    targetId: "gurd-anandpur-sahib",
    predicate: "occurred at Kesgarh Sahib",
    status: "verified",
    citation: "Kavi Sainapati, Sri Gur Sobha; Takht Sri Kesgarh Sahib Records",
  },
  {
    id: "edge-khalsa-1699-sri-gur-sobha",
    sourceId: "event-khalsa-1699",
    targetId: "ms-sri-gur-sobha",
    predicate: "documented in court chronicle",
    status: "disputed",
    citation: "Ganda Singh (ed.), Sri Gur Sobha (Punjabi University)",
    disputeNote:
      "Dr. Ganda Singh dates Kavi Sainapati's Sri Gur Sobha to c. 1711 CE, whereas certain later manuscript colophons carry 1741 CE copyist/completion dates.",
  },
  {
    id: "edge-khalsa-exhibition",
    sourceId: "event-khalsa-1699",
    targetId: "ex-khalsa-1699",
    predicate: "depicted in archival painting",
    status: "verified",
    citation: "Wikimedia Commons 19th-Century Pahari/Sikh School Painting",
  },
  {
    id: "edge-mai-bhago-muktsar",
    sourceId: "pers-mai-bhago",
    targetId: "event-muktsar-1705",
    predicate: "rallied Chali Mukte at Khidrana",
    status: "verified",
    citation: "Guru Kian Sakhian (Bhatt Vahis); Ardas Panthic Remembrance",
  },
  {
    id: "edge-mani-singh-damdama",
    sourceId: "pers-bhai-mani-singh",
    targetId: "ms-damdama-bir",
    predicate: "scribed under Guru Gobind Singh Ji",
    status: "verified",
    citation: "Prachin Panth Prakash; Gurinder Singh Mann (2001)",
  },
  {
    id: "edge-damdama-bir-takht",
    sourceId: "ms-damdama-bir",
    targetId: "gurd-damdama-sahib",
    predicate: "compiled at Guru Ki Kashi",
    status: "verified",
    citation: "Gurinder Singh Mann, The Making of Sikh Scripture (2001)",
  },
  {
    id: "edge-mani-singh-martyrdom-date",
    sourceId: "pers-bhai-mani-singh",
    targetId: "gurd-harmandir-sahib",
    predicate: "Head Granthi & martyrdom date variant",
    status: "disputed",
    citation: "Rattan Singh Bhangu vs. Kesar Singh Chhibbar; Encyclopaedia of Sikhism",
    disputeNote:
      "Sources unanimously record Bhai Mani Singh Ji's stewardship of Sri Harmandir Sahib, but date his Lahore martyrdom to either June 1737 CE (Bhangu/Ganda Singh) or 1738 CE (Chhibbar).",
  },
  {
    id: "edge-gobind-nanded",
    sourceId: "guru-gobind-singh",
    targetId: "event-nanded-1708",
    predicate: "conferred eternal Guruship",
    status: "verified",
    citation: "Kavi Sainapati, Sri Gur Sobha (Ch. 18); Bhat Vahi Talauda",
  },
  {
    id: "edge-nanded-hazur-sahib",
    sourceId: "event-nanded-1708",
    targetId: "gurd-hazur-sahib",
    predicate: "occurred at Nanded",
    status: "verified",
    citation: "Kavi Sainapati, Sri Gur Sobha (Ch. 18); Heritage Atlas",
  },
  {
    id: "edge-nanded-damdama-bir",
    sourceId: "event-nanded-1708",
    targetId: "ms-damdama-bir",
    predicate: "proclaimed perpetual Shabad Guru",
    status: "verified",
    citation: "SGGS Canonical Text; Sri Gur Sobha (Ch. 18)",
  },
  {
    id: "edge-kartarpur-bir-exhibition",
    sourceId: "ms-kartarpur-bir",
    targetId: "ex-kartarpur-folio",
    predicate: "visual folio specimen",
    status: "verified",
    citation: "Historic Sikh Manuscripts Photographic Record (Wikimedia Commons)",
  },
  {
    id: "edge-kartarpur-bir-pub",
    sourceId: "ms-kartarpur-bir",
    targetId: "pub-making-sikh-scripture",
    predicate: "analysed in textual scholarship",
    status: "verified",
    citation: "Pashaura Singh (OUP, 2000); Gurinder Singh Mann (OUP, 2001)",
  },
  {
    id: "edge-kahn-singh-mahan-kosh",
    sourceId: "pers-kahn-singh-nabha",
    targetId: "pub-mahan-kosh",
    predicate: "authored lexicon (1930)",
    status: "verified",
    citation: "Bhai Kahn Singh Nabha, Mahan Kosh (Patiala State Press, 1930)",
  },
  {
    id: "edge-mahan-kosh-vocab",
    sourceId: "pub-mahan-kosh",
    targetId: "vocab-ik-oankaar",
    predicate: "lexically documents",
    status: "verified",
    citation: "Mahan Kosh (1930 ed.), entry 'ੴ'",
  },
];

export function getKnowledgeNodeById(id: string): KnowledgeNode | undefined {
  return KNOWLEDGE_NODES.find((node) => node.id === id);
}

export function getConnectedEdges(nodeId: string): KnowledgeEdge[] {
  return KNOWLEDGE_EDGES.filter(
    (edge) => edge.sourceId === nodeId || edge.targetId === nodeId
  );
}

/**
 * Returns 1-hop directly connected nodes first, followed by shared-tag 2-hop
 * educational recommendations across sections, never inventing unreferenced edges.
 */
export function getRelatedRecommendations(
  nodeId: string,
  limit = 6
): { node: KnowledgeNode; edge?: KnowledgeEdge; hopLabel: string }[] {
  const origin = getKnowledgeNodeById(nodeId);
  if (!origin) return [];

  const results: { node: KnowledgeNode; edge?: KnowledgeEdge; hopLabel: string }[] = [];
  const seen = new Set<string>([nodeId]);

  for (const edge of getConnectedEdges(nodeId)) {
    const peerId = edge.sourceId === nodeId ? edge.targetId : edge.sourceId;
    if (seen.has(peerId)) continue;
    const peer = getKnowledgeNodeById(peerId);
    if (!peer) continue;
    seen.add(peerId);
    results.push({
      node: peer,
      edge,
      hopLabel: edge.status === "disputed" ? "Disputed scholarly link" : "Direct referenced link",
    });
  }

  if (results.length < limit) {
    // 2-hop neighbours through shared citations
    for (const firstHop of [...results]) {
      for (const edge2 of getConnectedEdges(firstHop.node.id)) {
        const peer2Id = edge2.sourceId === firstHop.node.id ? edge2.targetId : edge2.sourceId;
        if (seen.has(peer2Id)) continue;
        const peer2 = getKnowledgeNodeById(peer2Id);
        if (!peer2) continue;
        seen.add(peer2Id);
        results.push({
          node: peer2,
          edge: edge2,
          hopLabel: `Via ${firstHop.node.labelEn}`,
        });
        if (results.length >= limit) break;
      }
      if (results.length >= limit) break;
    }
  }

  return results.slice(0, limit);
}
