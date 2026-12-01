import type { ArticleRecord } from "@/lib/articles-store";

export interface StarterPinSeed {
  id: string;
  authorName: string;
  authorHandle: string;
  authorRole: string;
  authorBio: string;
  authorInterests: string[];
  authorAvatarPreset:
    | "khanda-crest"
    | "ik-onkar-medallion"
    | "rabab-scholar"
    | "nihang-shield"
    | "lotus-amritsar"
    | "parchment-quill"
    | "sovereign-baaj"
    | "darbar-lantern";
  title: string;
  description: string;
  category:
    | "Sikh Art & Miniature"
    | "Gurmukhi Calligraphy"
    | "Historical Photography"
    | "Gurdwara Architecture"
    | "Manuscript & Book Quotes";
  gurmukhiCalligraphy: string;
  visualPalette:
    | "darbar-gold"
    | "amrit-indigo"
    | "saffron-dawn"
    | "emerald-manuscript";
  imageDataUrl: string;
  focalPoint: "center" | "top" | "bottom";
  availableToCoordinate: boolean;
  artistContactNote: string;
  savesCount: number;
  createdAt: string;
  isUserCreated: boolean;
}

export interface GurbaniWordCard {
  id: string;
  gurmukhi: string;
  transliteration: string;
  meaning: string;
  angRef: string;
  reflection: string;
}

export interface SikhiTriviaQuestion {
  id: string;
  topic: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface MarqueeHeadline {
  id: string;
  badge: string;
  title: string;
  source: string;
  href: string;
  isExternal?: boolean;
}

export const STARTER_UPVOTE_COUNTS: Record<string, number> = {
  "starter-mool-mantar-grammar": 42,
  "starter-bhai-mardana-rabab": 38,
  "starter-anandpur-1699-sovereignty": 51,
  "starter-mai-bhago-khidrana": 47,
  "starter-guru-arjan-sukhmani": 33,
  "starter-darbar-sahib-architecture": 29,
};

export const STARTER_SIKHSTACKS_ARTICLES: ArticleRecord[] = [
  {
    id: "starter-mool-mantar-grammar",
    slug: "mool-mantar-gurmukhi-grammar-and-oneness",
    title: "The Grammar of Oneness: Reading the Mool Mantar in Original Gurmukhi",
    summary_short:
      "How the numeral ੧ (Ek), the open OoRa ਓਅੰਕਾਰੁ, and Guru Nanak Dev Ji's classical Gurmat syntax illuminate non-dual reality without losing personal devotion.",
    content_markdown: `> ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ਅਕਾਲ ਮੂਰਤਿ ਅਜੂਨੀ ਸੈਭੰ ਗੁਰ ਪ੍ਰਸਾਦਿ ॥

Every morning across Gurdwara Darbars, the opening lines of **Sri Guru Granth Sahib Ji** begin not with a word alone, but with a numeral: **੧ (Ek)** joined seamlessly to **ਓਅੰਕਾਰੁ (Oankaar)**. Traditional Nirmale and Sampradayik grammarians note that Guru Nanak Dev Ji placed the numeral deliberately so the reader encounters indivisible Unity *before* conceptual thought splits creator from creation.

### Why Syntax Matters in Santhiya
- **ਸਤਿ ਨਾਮੁ (Sat Naam):** Reality that does not fracture with time — Truth is the primal Name, preceding all languages.
- **ਕਰਤਾ ਪੁਰਖੁ (Karta Purakh):** Creative Agency that is simultaneously transcendent and intimately immanent (*Purakh* — dwelling within every vessel).
- **ਨਿਰਭਉ ਨਿਰਵੈਰੁ (Nirbhau Nirvair):** Fearlessness precedes love; where there is no fear of loss, animosity has no soil in which to grow.
- **ਗੁਰ ਪ੍ਰਸਾਦਿ (Gur Parsaad):** The entire contemplation culminates in *grace* — realized through the Guru's Sabad rather than ritual bargaining.

### Suggested Study Path
Pair your reading with Bhai Vir Singh's *Santhya Sri Guru Granth Sahib* or explore the **Foundations** deck to see how the Mool Mantar anchors the rest of Japji Sahib.`,
    cover_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib%2C_Amritsar_02.jpg?width=1200",
    author_id: null,
    author_name: "LearnSikhi Editorial",
    source_name: "Sri Guru Granth Sahib Ji · Ang 1",
    source_url: null,
    category: "Philosophy & Vichaar",
    tags: ["Philosophy & Vichaar", "Research & Essay", "Curated Starter"],
    status: "published",
    created_at: "2026-11-18T10:00:00.000Z",
    updated_at: "2026-11-18T10:00:00.000Z",
  },
  {
    id: "starter-anandpur-1699-sovereignty",
    slug: "vaisakhi-1699-anandpur-and-khalsa-sovereignty",
    title: "Vaisakhi 1699 at Anandpur: How the Khalsa Reimagined Civic Sovereignty",
    summary_short:
      "From the five hills around Anandpur Sahib to the call for five heads, Guru Gobind Singh Ji forged a fearless Panth rooted in accountability, langar, and Miri-Piri.",
    content_markdown: `On **Vaisakhi of 1699** atop Kesgarh Sahib in Anandpur, Guru Gobind Singh Ji did not merely form a defensive militia — he dissolved caste hierarchy in public view and established a covenant where even the Guru knelt to receive **Khande Di Pahul** from the Panj Pyare.

### The Five Beloved (Panj Pyare)
The five volunteers — **Bhai Daya Singh** (Lahore), **Bhai Dharam Singh** (Hastinapur), **Bhai Himmat Singh** (Jagannath Puri), **Bhai Mohkam Singh** (Dwarka), and **Bhai Sahib Singh** (Bidar) — hailed from four corners of the subcontinent, visibly uniting distinct regions and backgrounds into a single spiritual commonwealth.

### Principles of Miri & Piri
1. **Moral Sovereignty:** No earthly ruler commands a Sikh's conscience above Truth (*Sat*).
2. **Shared Protection:** The *Kirpan* and *Dhaal* exist to shield the vulnerable, never for aggression (*Deg Tegh Fateh*).
3. **Self-Governance:** Decisions of Panthic consequence belong to collective Sangat deliberation before Guru Granth Sahib Ji.`,
    cover_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20establishment%20of%20the%20Khalsa%20order%20and%20Panj%20Piare%20institution%20by%20Guru%20Gobind%20Singh%20and%20Mata%20Jito%20at%20Anandpur%20in%201699%2C%20circa%2019th%20century.jpg?width=1200",
    author_id: null,
    author_name: "Itihaas Archive",
    source_name: "Panth Prakash & Anandpur Chronicles",
    source_url: null,
    category: "Research & Essay",
    tags: ["Research & Essay", "Book Showcase", "History & Itihaas", "Curated Starter"],
    status: "published",
    created_at: "2026-11-15T09:00:00.000Z",
    updated_at: "2026-11-15T09:00:00.000Z",
  },
  {
    id: "starter-bhai-mardana-rabab",
    slug: "puratan-raag-kirtan-and-tanti-saaj-revival",
    title: "Strings of Awakening: Bhai Mardana Ji's Rabab & the 31 Raags of Gurbani",
    summary_short:
      "Why the Guru Sahibs arranged all 1,430 Angs by classical Indian Raag & Ghar rather than subject matter — and how the Rabab, Saranda, and Dilruba preserve each emotional mood.",
    content_markdown: `Long before printed anthologies, **Guru Nanak Dev Ji** traveled thousands of miles with his lifelong companion **Bhai Mardana Ji**, calling out, *"Mardana, play the Rabab — the Bani has come!"*

### Why 31 Classical Raags?
Unlike poetry organized solely by doctrine, Gurbani is structured around **31 main Raags** (plus mixed Raag forms) because **music bypasses intellectual defenses** and attunes the heart directly to humility, longing (*bairag*), courage (*bir ras*), and serene equipoise (*sehaj*).

### Traditional Tanti Saaj Instruments
- **Rabab:** Warm, meditative plucked string instrument played by Bhai Mardana Ji.
- **Saranda:** Bowed instrument popularized by Guru Arjan Dev Ji with deep, soulful sustain.
- **Taus & Dilruba:** Peacock-shaped and fret-guided bowed instruments of the Tenth Master's Darbar, ideal for vocal accompaniment in Raag Darbari and Raag Kalyan.

Visit **Granths & Kirtan** to listen to live Raag Kirtan streams sorted by **Pehar** (time-of-day Raag cycle).`,
    cover_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Nanak%20listening%20to%20musicians%2C%20circa%201680.jpg?width=1200",
    author_id: null,
    author_name: "Gurmat Sangeet Desk",
    source_name: "Puratan Raag Tradition",
    source_url: null,
    category: "Research & Essay",
    tags: ["Research & Essay", "Curated Starter"],
    status: "published",
    created_at: "2026-11-12T12:00:00.000Z",
    updated_at: "2026-11-12T12:00:00.000Z",
  },
  {
    id: "starter-mai-bhago-khidrana",
    slug: "mai-bhago-and-sikh-matriarchs-of-courage",
    title: "Mai Bhago at Khidrana: Steadfast Leadership in Moments of Crisis",
    summary_short:
      "Revisiting 1705 at Muktsar, where Mata Bhag Kaur Ji rallied the forty Singhs of Majha and rode beside Guru Gobind Singh Ji's retinue with unwavering resolve.",
    content_markdown: `In Sikh memory, leadership is never measured by titles — it is proven when fear threatens to scatter a community. In 1705, after a weary group of forty Sikhs from Majha felt compelled to sign a letter of disassociation (*Bedava*) under siege at Anandpur, **Mata Bhag Kaur Ji (Mai Bhago)** traveled from Jhabal to confront hesitation with gentle courage.

### The Turning Point at Khidrana (Sri Muktsar Sahib)
Gathering the forty Singhs, Mai Bhago led them across the Malwa plains to intercept the pursuing imperial force near the water reservoir of **Khidrana**, giving Guru Gobind Singh Ji crucial strategic elevation. After the fierce battle, the Guru lovingly tore up the *Bedava* before **Bhai Maha Singh Ji** as he breathed his last, blessing the forty as the **Chali Mukte** (Forty Liberated Ones).

Explore the stories of Mata Khivi Ji, Bibi Bhani Ji, Mata Sundari Ji, and Sada Kaur in our **Sikh Women** archive.`,
    cover_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Detail%20from%20a%20painting%20showing%20Mai%20Bhago%20in%20the%20Battle%20of%20Muktsar%2C%20Sikh%20school%2C%20Punjab%20Plains%2C%20late%2019th%20century.jpg?width=1200",
    author_id: null,
    author_name: "Panthic Heritage Circle",
    source_name: "Sri Muktsar Sahib Historical Record",
    source_url: null,
    category: "Sikh Business / Community",
    tags: ["Sikh Business / Community", "History & Itihaas", "Curated Starter"],
    status: "published",
    created_at: "2026-11-10T14:00:00.000Z",
    updated_at: "2026-11-10T14:00:00.000Z",
  },
  {
    id: "starter-guru-arjan-sukhmani",
    slug: "reading-sukhmani-sahib-as-practical-psychology",
    title: "Sukhmani Sahib & Modern Anxiety: Guru Arjan Dev Ji's 24 Ashtpadis of Inner Peace",
    summary_short:
      "Composed beside the serene Ramsar Sarovar in Amritsar, Sukhmani Sahib offers a systematic map from restless overthinking to steady compassion and Seva.",
    content_markdown: `Sitting beside the tranquil waters of **Ramsar Sarovar** in Amritsar at the turn of the 17th century, **Guru Arjan Dev Ji** composed **Sukhmani Sahib** — the *Jewel of Peace* — across 24 *Ashtpadis* (octaves of eight stanzas each) in Raag Gauri.

### Key Shifts Across the Ashtpadis
1. **Ashtpadi 1 — Remembering What Grounds You:** Peace is not the absence of duty; it is anchoring attention on the Imperishable (*Simran*) amidst daily noise.
2. **Ashtpadi 8 — The Brahm Giani:** True spiritual maturity appears as effortless humility, looking upon all beings equally like the sun shining without preference.
3. **Ashtpadi 17 — Integrity in Speech:** Guarding the mind from slander (*nindiya*) frees enormous emotional energy for creative Seva.`,
    cover_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru%20Arjan%20painting.jpg?width=1200",
    author_id: null,
    author_name: "Amritsar Study Group",
    source_name: "Sri Guru Granth Sahib Ji · Ang 262",
    source_url: null,
    category: "Book Showcase",
    tags: ["Book Showcase", "Philosophy & Vichaar", "Curated Starter"],
    status: "published",
    created_at: "2026-11-08T08:30:00.000Z",
    updated_at: "2026-11-08T08:30:00.000Z",
  },
  {
    id: "starter-darbar-sahib-architecture",
    slug: "four-doors-of-harmandir-sahib-architectural-theology",
    title: "Four Doors and a Lower Plinth: Architectural Theology of Sri Harmandir Sahib",
    summary_short:
      "Why Harmandir Sahib was built lower than the surrounding city with entrances facing all four cardinal directions — turning stone, water, and gold into living philosophy.",
    content_markdown: `Most grand monuments sit atop high hills, forcing visitors to climb upward in awe. **Guru Ram Das Ji** and **Guru Arjan Dev Ji** designed **Sri Harmandir Sahib** in the exact opposite spirit:

- **Descend to Enter:** Visitors walk *down* steps into the sacred precinct, embodying the Gurmat principle that **humility precedes wisdom** (*mithat neevin Nanaka gun changiaiyaan tatt*).
- **Four Open Doors:** Unlike single-entrance temples of the era, Harmandir Sahib opens on North, South, East, and West — welcoming seekers from every caste, faith, and horizon without barrier.
- **Set Upon Living Water:** Surrounded by the *Amrit Sarovar*, the sanctuary reflects sky and gold alike, reminding the visitor that the Creator resides equally within stillness and motion.`,
    cover_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20Golden%20Temple%2C%20Amritsar%2C%20circa%20late-19th%20century.png?width=1200",
    author_id: null,
    author_name: "Sangat Architecture Notes",
    source_name: "Harmandir Sahib Architectural Heritage",
    source_url: null,
    category: "Sikh Business / Community",
    tags: ["Sikh Business / Community", "Community", "Curated Starter"],
    status: "published",
    created_at: "2026-11-05T16:15:00.000Z",
    updated_at: "2026-11-05T16:15:00.000Z",
  },
];

export const STARTER_SIKHINTEREST_PINS: StarterPinSeed[] = [
  {
    id: "starter-pin-puratan-darbar",
    authorName: "LearnSikhi Archive",
    authorHandle: "learnsikhi_archive",
    authorRole: "Itihaas Archivist",
    authorBio:
      "Curating classical Gurmat paintings, fresco studies, and Gurmukhi calligraphy for the Sangat.",
    authorInterests: ["Sikh Art & Miniature", "Gurmukhi Calligraphy"],
    authorAvatarPreset: "darbar-lantern",
    title: "Puratan Darbar Sahib Sanctuary Painting",
    description:
      "Golden reflections across the Amrit Sarovar illustrating the four-doored sanctuary where Kirtan flows continuously.",
    category: "Gurdwara Architecture",
    gurmukhiCalligraphy: "ਡਿਠੇ ਸਭੇ ਥਾਵ ਨਹੀ ਤੁਧੁ ਜੇਹਿਆ ॥",
    visualPalette: "darbar-gold",
    imageDataUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20Golden%20Temple%2C%20Amritsar%2C%20circa%20late-19th%20century.png?width=1200",
    focalPoint: "center",
    availableToCoordinate: false,
    artistContactNote: "",
    savesCount: 34,
    createdAt: "Curated Heritage",
    isUserCreated: false,
  },
  {
    id: "starter-pin-anandpur-kesgarh",
    authorName: "Itihaas Archivist",
    authorHandle: "itihaas_archivist",
    authorRole: "Itihaas Archivist",
    authorBio: "Documenting historical Gurdwaras and the Shivalik foothills.",
    authorInterests: ["Sikh Architecture", "Sikh History"],
    authorAvatarPreset: "sovereign-baaj",
    title: "Takht Sri Kesgarh Sahib — Birthplace of the Khalsa",
    description:
      "Site of Vaisakhi 1699 in Anandpur Sahib, where Guru Gobind Singh Ji initiated the Panj Pyare.",
    category: "Gurdwara Architecture",
    gurmukhiCalligraphy: "ਵਾਹੁ ਵਾਹੁ ਗੋਬਿੰਦ ਸਿੰਘ ਆਪੇ ਗੁਰ ਚੇਲਾ ॥",
    visualPalette: "amrit-indigo",
    imageDataUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20establishment%20of%20the%20Khalsa%20order%20and%20Panj%20Piare%20institution%20by%20Guru%20Gobind%20Singh%20and%20Mata%20Jito%20at%20Anandpur%20in%201699%2C%20circa%2019th%20century.jpg?width=1200",
    focalPoint: "center",
    availableToCoordinate: false,
    artistContactNote: "",
    savesCount: 29,
    createdAt: "Curated Heritage",
    isUserCreated: false,
  },
  {
    id: "starter-pin-mool-mantar-kalam",
    authorName: "Gurmukhi Kalam Studio",
    authorHandle: "gurmukhi_kalam",
    authorRole: "Visual Artist",
    authorBio: "Traditional reed-pen (kalam) Larivaar and Gurmukhi calligraphy.",
    authorInterests: ["Gurmukhi Calligraphy", "Manuscript & Book Quotes"],
    authorAvatarPreset: "parchment-quill",
    title: "Ik Onkar & Mool Mantar Script Study",
    description:
      "Hand-lettered Gurmukhi meditation on Ang 1: indivisible Unity expressed before speech.",
    category: "Gurmukhi Calligraphy",
    gurmukhiCalligraphy: "ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ॥",
    visualPalette: "saffron-dawn",
    imageDataUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib%2C_Amritsar_02.jpg?width=1200",
    focalPoint: "center",
    availableToCoordinate: false,
    artistContactNote: "",
    savesCount: 41,
    createdAt: "Curated Heritage",
    isUserCreated: false,
  },
  {
    id: "starter-pin-night-sarovar",
    authorName: "Amrit Sarovar Study",
    authorHandle: "amritsar_heritage",
    authorRole: "Sangat Member",
    authorBio: "Preserving Sikh architectural studies and nocturnal photography.",
    authorInterests: ["Historical Photography", "Gurdwara Architecture"],
    authorAvatarPreset: "lotus-amritsar",
    title: "Sovereign Ride of Sri Guru Gobind Singh Ji",
    description:
      "Classical Punjab Plains miniature depicting Guru Gobind Singh Ji in contemplative majesty.",
    category: "Sikh Art & Miniature",
    gurmukhiCalligraphy: "ਸਭੈ ਘਟ ਰਾਮੁ ਬੋਲੈ ਰਾਮਾ ਬੋਲੈ ॥",
    visualPalette: "amrit-indigo",
    imageDataUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Gobind%20Singh%20on%20horseback%2C%20Punjab%20Plains%2C%20mid-19th%20century.jpg?width=1200",
    focalPoint: "center",
    availableToCoordinate: false,
    artistContactNote: "",
    savesCount: 37,
    createdAt: "Curated Heritage",
    isUserCreated: false,
  },
  {
    id: "starter-pin-rabab-heritage",
    authorName: "Gurmat Sangeet Guild",
    authorHandle: "tanti_saaj",
    authorRole: "Raag & Tanti Saaj Student",
    authorBio: "Archiving classical Raag scales, ghar notation, and Tanti Saaj.",
    authorInterests: ["Puratan Kirtan", "Sikh Art & Miniature"],
    authorAvatarPreset: "rabab-scholar",
    title: "Bhai Mardana Ji's Rabab & Spiritual Melody",
    description:
      "Where classical melody meets Gurbani Sabad — honoring the unbroken lineage of Puratan Raag Kirtan.",
    category: "Sikh Art & Miniature",
    gurmukhiCalligraphy: "ਜੈਸੀ ਮੈ ਆਵੈ ਖਸਮ ਕੀ ਬਾਣੀ ਤੈਸੜਾ ਕਰੀ ਗਿਆਨੁ ਵੇ ਲਾਲੋ ॥",
    visualPalette: "emerald-manuscript",
    imageDataUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Nanak%20listening%20to%20musicians%2C%20circa%201680.jpg?width=1200",
    focalPoint: "center",
    availableToCoordinate: false,
    artistContactNote: "",
    savesCount: 24,
    createdAt: "Curated Heritage",
    isUserCreated: false,
  },
  {
    id: "starter-pin-sarbat-da-bhala",
    authorName: "Nirmal Parchment",
    authorHandle: "nirmal_parchment",
    authorRole: "Independent Sikh Researcher",
    authorBio: "Collecting illuminating quotes from Ardas, Vaaran, and Guru Granth Sahib Ji.",
    authorInterests: ["Manuscript & Book Quotes", "Gurbani Research"],
    authorAvatarPreset: "ik-onkar-medallion",
    title: "Nanak Naam Chardi Kala — Universal Wellbeing",
    description:
      "The closing refrain of Sikh Ardas praying for radiant resilience and the flourishing of all humanity.",
    category: "Manuscript & Book Quotes",
    gurmukhiCalligraphy: "ਨਾਨਕ ਨਾਮ ਚੜ੍ਹਦੀ ਕਲਾ ਤੇਰੇ ਭਾਣੇ ਸਰਬੱਤ ਦਾ ਭਲਾ ॥",
    visualPalette: "darbar-gold",
    imageDataUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Portrait%20of%20Guru%20Tegh%20Bahadur%20by%20painter%20Ahsan.jpg?width=1200",
    focalPoint: "top",
    availableToCoordinate: false,
    artistContactNote: "",
    savesCount: 52,
    createdAt: "Curated Heritage",
    isUserCreated: false,
  },
];

export const DAILY_GURBANI_WORDS: GurbaniWordCard[] = [
  {
    id: "word-chardi-kala",
    gurmukhi: "ਚੜ੍ਹਦੀ ਕਲਾ",
    transliteration: "Chardi Kala",
    meaning: "Ever-ascending, buoyant inner spirit",
    angRef: "Ardas • Panthic Ethos",
    reflection:
      "Not naive optimism, but unshakable spiritual altitude that greets adversity with calm courage and gratitude.",
  },
  {
    id: "word-hukam",
    gurmukhi: "ਹੁਕਮੁ",
    transliteration: "Hukam",
    meaning: "Cosmic Divine Order & Law of Harmony",
    angRef: "Japji Sahib • Ang 1",
    reflection:
      "Guru Nanak Dev Ji teaches that aligning with Hukam dissolves ego-driven resistance (*haumai*).",
  },
  {
    id: "word-seva",
    gurmukhi: "ਸੇਵਾ",
    transliteration: "Seva",
    meaning: "Selfless service rendered with humility & joy",
    angRef: "Sri Guru Granth Sahib Ji • Ang 26",
    reflection:
      "Serving creation without seeking applause turns everyday labor into living worship (*vich duniya sev kamaiye*).",
  },
  {
    id: "word-sehaj",
    gurmukhi: "ਸਹਜ",
    transliteration: "Sehaj",
    meaning: "Natural spiritual equipoise & unhurried stillness",
    angRef: "Anand Sahib • Ang 917",
    reflection:
      "A calm clarity born not from suppressing life, but from deep harmony with Truth.",
  },
  {
    id: "word-nirbhau",
    gurmukhi: "ਨਿਰਭਉ",
    transliteration: "Nirbhau",
    meaning: "Completely fearless; beyond intimidation",
    angRef: "Mool Mantar • Ang 1",
    reflection:
      "When one recognizes the Eternal Creator as Sovereign, fear of tyrannical power fades away.",
  },
  {
    id: "word-sangat",
    gurmukhi: "ਸਾਧ ਸੰਗਤਿ",
    transliteration: "Saadh Sangat",
    meaning: "Fellowship of sincere seekers of Truth",
    angRef: "Sukhmani Sahib • Ang 271",
    reflection:
      "Just as sandalwood scents neighboring trees, uplifting community refines character naturally.",
  },
  {
    id: "word-vand-chhako",
    gurmukhi: "ਵੰਡ ਛਕਣਾ",
    transliteration: "Vand Chhako",
    meaning: "Share what you earn generously with all",
    angRef: "Core Sikh Pillar",
    reflection:
      "Together with *Naam Japo* and *Kirat Karo*, sharing sustenance anchors *Langar* and community care.",
  },
  {
    id: "word-gurparsaad",
    gurmukhi: "ਗੁਰ ਪ੍ਰਸਾਦਿ",
    transliteration: "Gur Parsaad",
    meaning: "By the Grace and Illumination of the True Guru",
    angRef: "Mool Mantar • Ang 1",
    reflection:
      "Every shift toward wisdom is received as a gift of grace through the Guru's Sabad rather than egoic pride.",
  },
];

export const QUICK_SIKHI_TRIVIA: SikhiTriviaQuestion[] = [
  {
    id: "trivia-1",
    topic: "Sri Guru Granth Sahib Ji",
    question: "How many main classical Raags organize the bani in Sri Guru Granth Sahib Ji?",
    options: ["15 Raags", "21 Raags", "31 Raags", "42 Raags"],
    correctIndex: 2,
    explanation:
      "The 1,430 Angs of Sri Guru Granth Sahib Ji are curated across 31 main classical Raags (beginning with Sri Raag on Ang 14 and concluding with Jaijavanti).",
  },
  {
    id: "trivia-2",
    topic: "Gurmukhi Heritage",
    question: "Which Guru Sahib standardized and popularized the Gurmukhi script and instituted Langar systematically?",
    options: [
      "Guru Angad Dev Ji",
      "Guru Har Rai Ji",
      "Guru Hargobind Sahib Ji",
      "Guru Tegh Bahadur Ji",
    ],
    correctIndex: 0,
    explanation:
      "Second Master Guru Angad Dev Ji refined and taught Gurmukhi to all regardless of background, alongside expanding Langar with Mata Khivi Ji at Khadur Sahib.",
  },
  {
    id: "trivia-3",
    topic: "Miri-Piri",
    question: "Who built the Akal Takht (Throne of the Timeless) in 1606 opposite Sri Harmandir Sahib?",
    options: [
      "Guru Arjan Dev Ji",
      "Guru Hargobind Sahib Ji",
      "Guru Gobind Singh Ji",
      "Baba Buddha Ji",
    ],
    correctIndex: 1,
    explanation:
      "Sixth Master Guru Hargobind Sahib Ji wore the twin swords of Miri (temporal sovereignty) and Piri (spiritual truth) and established Akal Takht Sahib.",
  },
  {
    id: "trivia-4",
    topic: "Vaisakhi 1699",
    question: "Which town hosted the historic Vaisakhi gathering of 1699 where the Khalsa was revealed?",
    options: [
      "Sultanpur Lodhi",
      "Goindval Sahib",
      "Anandpur Sahib",
      "Talwandi Sabo",
    ],
    correctIndex: 2,
    explanation:
      "At Takht Sri Kesgarh Sahib in Anandpur Sahib on Vaisakhi 1699, Guru Gobind Singh Ji initiated the Panj Pyare and revealed the Khalsa.",
  },
  {
    id: "trivia-5",
    topic: "Sikh Matriarchs",
    question: "Whose Seva in managing the Langar is honored by name inside Sri Guru Granth Sahib Ji (Ang 967)?",
    options: [
      "Mata Khivi Ji",
      "Mai Bhago Ji",
      "Bibi Nanaki Ji",
      "Mata Gujri Ji",
    ],
    correctIndex: 0,
    explanation:
      "Bhatt Balwand & Rai Satta's Vaar on Ang 967 praises Mata Khivi Ji's boundless generosity in serving nutritious kheer enriched with ghee to the Sangat.",
  },
  {
    id: "trivia-6",
    topic: "Primary Sources",
    question: "Which classical companion and scribe assisted Guru Arjan Dev Ji in compiling the Adi Granth at Ramsar?",
    options: [
      "Bhai Mani Singh Ji",
      "Bhai Gurdas Ji",
      "Bhai Nand Lal Ji",
      "Baba Deep Singh Ji",
    ],
    correctIndex: 1,
    explanation:
      "Bhai Gurdas Ji inscribed the Adi Granth under Guru Arjan Dev Ji's direct guidance at Ramsar Sarovar in 1604, and authored the celebrated 40 Vaaran.",
  },
];

export const STARTER_SIKHI_HEADLINES: MarqueeHeadline[] = [
  {
    id: "hl-1",
    badge: "Scripture",
    title: "Mool Mantar & Japji Sahib: Interactive Breakdown across all 38 Pauris",
    source: "Foundations Deck",
    href: "/foundations",
  },
  {
    id: "hl-2",
    badge: "Raag Kirtan",
    title: "Listen by Pehar: Traditional 31 Classical Raags & Puratan Tracks",
    source: "Granths & Kirtan",
    href: "/granths",
  },
  {
    id: "hl-3",
    badge: "Itihaas",
    title: "Matriarchs of the Panth: Mata Khivi Ji, Bibi Bhani Ji & Mai Bhago Ji",
    source: "Sikh Women Archive",
    href: "/matriarchs",
  },
  {
    id: "hl-4",
    badge: "Practice",
    title: "Daily Chardi Kala Sprint & Gurmat Scenario Simulator",
    source: "Sikhi Games",
    href: "/games",
  },
  {
    id: "hl-5",
    badge: "Research",
    title: "Ask Khoj AI: Search Gurmat Questions Grounded in Canonical Works",
    source: "Khoj AI",
    href: "/ask",
  },
  {
    id: "hl-6",
    badge: "Community",
    title: "Browse Verified Panthic News, Gurdwaras & Scholarship Dispatches",
    source: "Explore & News",
    href: "/news",
  },
];
