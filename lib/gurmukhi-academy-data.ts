/**
 * Authentic Gurmukhi Painti Akhar (35 letters + Naveen Toli),
 * 10 Laga Matra vowel signs, and Beginner/Intermediate Vocabulary &
 * Reading Comprehension exercises. Zero paid AI and zero synthetic TTS.
 */

export interface GurmukhiLetter {
  id: string;
  char: string;
  name: string;
  phonetic: string;
  rowGroup: string;
  articulation: string;
  exampleWord: string;
  exampleMeaning: string;
}

export interface GurmukhiMatra {
  id: string;
  symbol: string;
  name: string;
  gurmukhiName: string;
  soundCue: string;
  placement: string;
  exampleWithKakka: string;
  exampleTranslit: string;
}

export interface GurmukhiVocabEntry {
  id: string;
  level: "beginner" | "intermediate";
  word: string;
  translit: string;
  meaning: string;
  context: string;
}

export interface ReadingPassage {
  id: string;
  level: "beginner" | "intermediate";
  title: string;
  gurmukhi: string;
  translit: string;
  translation: string;
  source: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export const GURMUKHI_LETTERS: GurmukhiLetter[] = [
  // Row 1: Matra Varg (Vowel carriers + s, h)
  { id: "ura", char: "ੳ", name: "Oora (ਊੜਾ)", phonetic: "O / U carrier", rowGroup: "Row 1 (Mukh Varg)", articulation: "Vowel carrier paired with Aunkar/Dulainkar/Hora for u, oo, o.", exampleWord: "ਉਪਦੇਸ (Updes)", exampleMeaning: "Spiritual counsel" },
  { id: "aira", char: "ਅ", name: "Aira (ਐੜਾ)", phonetic: "A / Aa carrier", rowGroup: "Row 1 (Mukh Varg)", articulation: "Open short 'a' (as in 'about'); carries Kanna, Dulavan, Kanaura.", exampleWord: "ਅਮਰ (Amar)", exampleMeaning: "Immortal / Eternal" },
  { id: "iri", char: "ੲ", name: "Eeri (ਈੜੀ)", phonetic: "I / E carrier", rowGroup: "Row 1 (Mukh Varg)", articulation: "Carries Sihari, Bihari, Lavan for i, ee, e.", exampleWord: "ਇਕ (Ik)", exampleMeaning: "One" },
  { id: "sassa", char: "ਸ", name: "Sassa (ਸੱਸਾ)", phonetic: "S (as in 'sat')", rowGroup: "Row 1 (Mukh Varg)", articulation: "Voiceless dental/alveolar sibilant.", exampleWord: "ਸਤਿ (Sat)", exampleMeaning: "Truth" },
  { id: "haha", char: "ਹ", name: "Haha (ਹਾਹਾ)", phonetic: "H (as in 'hukam')", rowGroup: "Row 1 (Mukh Varg)", articulation: "Glottal breath consonant; carries low-tone nuances in Punjabi speech.", exampleWord: "ਹਰਿ (Hari)", exampleMeaning: "The Sustainer" },

  // Row 2: Kavarg (Velar)
  { id: "kakka", char: "ਕ", name: "Kakka (ਕੱਕਾ)", phonetic: "K (un-aspirated)", rowGroup: "Row 2 (Ka-varg)", articulation: "Soft velar stop without breath puff (similar to 'k' in 'skin').", exampleWord: "ਕਿਰਤ (Kirat)", exampleMeaning: "Honest labour" },
  { id: "khakha", char: "ਖ", name: "Khakha (ਖੱਖਾ)", phonetic: "Kh (aspirated)", rowGroup: "Row 2 (Ka-varg)", articulation: "Aspirated 'k' with clear puff of breath.", exampleWord: "ਖਾਲਸਾ (Khalsa)", exampleMeaning: "Sovereign Pure Order" },
  { id: "gagga", char: "ਗ", name: "Gagga (ਗੱਗਾ)", phonetic: "G (hard)", rowGroup: "Row 2 (Ka-varg)", articulation: "Voiced velar stop as in 'go'.", exampleWord: "ਗੁਰ (Gur)", exampleMeaning: "Guru / Enlightener" },
  { id: "ghagga", char: "ਘ", name: "Ghagga (ਘੱਗਾ)", phonetic: "Gh (tonal)", rowGroup: "Row 2 (Ka-varg)", articulation: "Initially unvoiced low-tone 'k' with pitch contour; medial/final voiced.", exampleWord: "ਘਰੁ (Ghar)", exampleMeaning: "Home / Inner sanctuary" },
  { id: "nganga", char: "ਙ", name: "Nganga (ਙੰਙਾ)", phonetic: "Ng (velar nasal)", rowGroup: "Row 2 (Ka-varg)", articulation: "Nasal sound as in 'sing'; appears mainly inside Gurbani vocabulary.", exampleWord: "ਸੰਙ (Sang)", exampleMeaning: "Fellowship / Union" },

  // Row 3: Chavarg (Palatal)
  { id: "chacha", char: "ਚ", name: "Chacha (ਚੱਚਾ)", phonetic: "Ch (un-aspirated)", rowGroup: "Row 3 (Cha-varg)", articulation: "Clear palatal stop without strong aspiration.", exampleWord: "ਚਰਨ (Charan)", exampleMeaning: "Lotus feet / Humility" },
  { id: "chhachha", char: "ਛ", name: "Chhachha (ਛੱਛਾ)", phonetic: "Chh (aspirated)", rowGroup: "Row 3 (Cha-varg)", articulation: "Strong breathy 'ch' sound.", exampleWord: "ਛਾਇਆ (Chhaia)", exampleMeaning: "Protective shade" },
  { id: "jajja", char: "ਜ", name: "Jajja (ਜੱਜਾ)", phonetic: "J (voiced)", rowGroup: "Row 3 (Cha-varg)", articulation: "Palatal 'j' as in 'joy'.", exampleWord: "ਜਪੁ (Jap)", exampleMeaning: "Mindful remembrance" },
  { id: "jhajja", char: "ਝ", name: "Jhajja (ਝੱਝਾ)", phonetic: "Jh (tonal)", rowGroup: "Row 3 (Cha-varg)", articulation: "Voiced-aspirated historical / low-tone palatal consonant.", exampleWord: "ਝੋਲਿ (Jhol)", exampleMeaning: "Cradle / Embrace" },
  { id: "nyanya", char: "ਞ", name: "Nyanya (ਞੰਞਾ)", phonetic: "Ny (palatal nasal)", rowGroup: "Row 3 (Cha-varg)", articulation: "Soft palatal nasal sound ('ny' in 'canyon'); common in Gurbani endings.", exampleWord: "ਗਿਆਨੁ / ਞਾਣ", exampleMeaning: "Spiritual wisdom" },

  // Row 4: Taivarg (Retroflex)
  { id: "tainka", char: "ਟ", name: "Tainka (ਟੈਂਕਾ)", phonetic: "T (retroflex)", rowGroup: "Row 4 (Tai-varg)", articulation: "Tongue tip curled back against hard palate.", exampleWord: "ਟਿਕਾ (Tika)", exampleMeaning: "Steadfastness" },
  { id: "thatha", char: "ਠ", name: "Thatha (ਠੱਠਾ)", phonetic: "Th (retroflex asp.)", rowGroup: "Row 4 (Tai-varg)", articulation: "Curled tongue stop with strong puff of air.", exampleWord: "ਠਾਕੁਰ (Thakur)", exampleMeaning: "Lord Master" },
  { id: "dadda", char: "ਡ", name: "Dadda (ਡੱਡਾ)", phonetic: "D (retroflex)", rowGroup: "Row 4 (Tai-varg)", articulation: "Hard curled 'd' (distinct from soft dental 'ਦ').", exampleWord: "ਡਰੁ (Dar)", exampleMeaning: "Reverent awe" },
  { id: "dhadda", char: "ਢ", name: "Dhadda (ਢੱਡਾ)", phonetic: "Dh (retroflex tonal)", rowGroup: "Row 4 (Tai-varg)", articulation: "Retroflex tonal consonant (like 'ਢਾਡੀ' Dhadi).", exampleWord: "ਢਾਡੀ (Dhadi)", exampleMeaning: "Heroic ballad singer" },
  { id: "nana", char: "ਣ", name: "Nana (ਣਾਣਾ)", phonetic: "N (retroflex)", rowGroup: "Row 4 (Tai-varg)", articulation: "Curled-tongue nasal 'n'; appears in SGGS words such as 'ਬਾਣੀ'.", exampleWord: "ਬਾਣੀ (Bani)", exampleMeaning: "Sacred Word / Composition" },

  // Row 5: Tavarg (Dental)
  { id: "tatta", char: "ਤ", name: "Tatta (ਤੱਤਾ)", phonetic: "T (soft dental)", rowGroup: "Row 5 (Ta-varg)", articulation: "Tongue touches upper teeth smoothly (like 't' in Spanish/Italian).", exampleWord: "ਤੇਰਾ (Tera)", exampleMeaning: "Yours" },
  { id: "thattha", char: "ਥ", name: "Thattha (ਥੱਥਾ)", phonetic: "Th (dental asp.)", rowGroup: "Row 5 (Ta-varg)", articulation: "Soft dental 't' followed by clear breath puff.", exampleWord: "ਥਾਨੁ (Thaan)", exampleMeaning: "Sacred place" },
  { id: "dadda_soft", char: "ਦ", name: "Dadda (ਦੱਦਾ)", phonetic: "D (soft dental)", rowGroup: "Row 5 (Ta-varg)", articulation: "Soft dental 'd' with tongue behind upper teeth.", exampleWord: "ਦਇਆ (Daia)", exampleMeaning: "Compassion" },
  { id: "dhadda_soft", char: "ਧ", name: "Dhadda (ਧੱਧਾ)", phonetic: "Dh (dental tonal)", rowGroup: "Row 5 (Ta-varg)", articulation: "Soft dental aspirated/tonal stop.", exampleWord: "ਧਰਮ (Dharam)", exampleMeaning: "Righteous duty" },
  { id: "nanna", char: "ਨ", name: "Nanna (ਨੱਨਾ)", phonetic: "N (dental)", rowGroup: "Row 5 (Ta-varg)", articulation: "Standard front nasal 'n' as in 'ਨਾਨਕ'.", exampleWord: "ਨਾਮੁ (Naam)", exampleMeaning: "Divine Name" },

  // Row 6: Pavarg (Labial)
  { id: "pappa", char: "ਪ", name: "Pappa (ਪੱਪਾ)", phonetic: "P (un-aspirated)", rowGroup: "Row 6 (Pa-varg)", articulation: "Closed-lip 'p' without extra puff.", exampleWord: "ਪ੍ਰੇਮ (Prem)", exampleMeaning: "Divine Love" },
  { id: "phapha", char: "ਫ", name: "Phapha (ਫੱਫਾ)", phonetic: "Ph (aspirated)", rowGroup: "Row 6 (Pa-varg)", articulation: "Aspirated 'p+h' stop with both lips.", exampleWord: "ਫਲੁ (Phal)", exampleMeaning: "Fruit / Reward" },
  { id: "babba", char: "ਬ", name: "Babba (ਬੱਬਾ)", phonetic: "B (voiced labial)", rowGroup: "Row 6 (Pa-varg)", articulation: "Voiced 'b' as in 'brother'.", exampleWord: "ਬਿਬੇਕ (Bibek)", exampleMeaning: "Spiritual discernment" },
  { id: "bhabba", char: "ਭ", name: "Bhabba (ਭੱਭਾ)", phonetic: "Bh (labial tonal)", rowGroup: "Row 6 (Pa-varg)", articulation: "Tonal labial stop as in 'ਭਗਤ'.", exampleWord: "ਭਗਤਿ (Bhagti)", exampleMeaning: "Devotion" },
  { id: "mamma", char: "ਮ", name: "Mamma (ਮੱਮਾ)", phonetic: "M (bilabial nasal)", rowGroup: "Row 6 (Pa-varg)", articulation: "Standard 'm' as in 'ਮਨ'.", exampleWord: "ਮਨ (Man)", exampleMeaning: "Mind / Heart" },

  // Row 7: Antim Varg (Sonorants)
  { id: "yaiyya", char: "ਯ", name: "Yaiyya (ਯੱਯਾ)", phonetic: "Y (as in 'yes')", rowGroup: "Row 7 (Antim Varg)", articulation: "Palatal approximant 'y'.", exampleWord: "ਯਾਦ (Yaad)", exampleMeaning: "Remembrance" },
  { id: "rara", char: "ਰ", name: "Rara (ਰਾਰਾ)", phonetic: "R (tapped)", rowGroup: "Row 7 (Antim Varg)", articulation: "Crisp single-tap rolled 'r'.", exampleWord: "ਰਹਾਉ (Rahao)", exampleMeaning: "Pause / Central theme" },
  { id: "lalla", char: "ਲ", name: "Lalla (ਲੱਲਾ)", phonetic: "L", rowGroup: "Row 7 (Antim Varg)", articulation: "Clear alveolar 'l'.", exampleWord: "ਲੰਗਰ (Langar)", exampleMeaning: "Community kitchen" },
  { id: "vava", char: "ਵ", name: "Vava (ਵੱਵਾ)", phonetic: "V / W", rowGroup: "Row 7 (Antim Varg)", articulation: "Labiodental glide between soft 'v' and 'w'.", exampleWord: "ਵਾਹਿਗੁਰੂ (Waheguru)", exampleMeaning: "Wondrous Enlightener" },
  { id: "rara_hard", char: "ੜ", name: "Rara (ੜਾੜਾ)", phonetic: "Rh (retroflex flap)", rowGroup: "Row 7 (Antim Varg)", articulation: "Tongue curls back and flaps forward quickly (never begins a word).", exampleWord: "ਪੜ੍ਹਨਾ (Parhna)", exampleMeaning: "To read / study" },

  // Naveen Toli (6 dotted letters)
  { id: "shasha", char: "ਸ਼", name: "Sasse Pair Bindi", phonetic: "Sh (as in 'shine')", rowGroup: "Naveen Toli", articulation: "Palatal-alveolar fricative.", exampleWord: "ਸ਼ਬਦ (Shabad)", exampleMeaning: "Sacred hymn" },
  { id: "khakha_dot", char: "ਖ਼", name: "Khakhe Pair Bindi", phonetic: "Kh (velar fricative)", rowGroup: "Naveen Toli", articulation: "Guttural fricative ('kh' as in 'Bach') in Persian-Arabic loanwords.", exampleWord: "ਖ਼ਾਲਿਸ (Khalis)", exampleMeaning: "Pure" },
  { id: "gagga_dot", char: "ਗ਼", name: "Gagge Pair Bindi", phonetic: "Gh (uvular)", rowGroup: "Naveen Toli", articulation: "Voiced uvular fricative.", exampleWord: "ਗ਼ਰੀਬ (Gharib)", exampleMeaning: "Humble / Meek" },
  { id: "zazza", char: "ਜ਼", name: "Jajje Pair Bindi", phonetic: "Z (as in 'zero')", rowGroup: "Naveen Toli", articulation: "Voiced alveolar fricative.", exampleWord: "ਜ਼ੋਰ (Zor)", exampleMeaning: "Strength" },
  { id: "faffa", char: "ਫ਼", name: "Phaphe Pair Bindi", phonetic: "F (as in 'faith')", rowGroup: "Naveen Toli", articulation: "Labiodental fricative.", exampleWord: "ਫ਼ਤਹਿ (Fateh)", exampleMeaning: "Spiritual Victory" },
  { id: "lalla_dot", char: "ਲ਼", name: "Lalle Pair Bindi", phonetic: "L (retroflex)", rowGroup: "Naveen Toli", articulation: "Curled retroflex 'l' distinct in rural Punjabi dialects.", exampleWord: "ਖਾਲ਼ਸਾ / ਗਲ਼", exampleMeaning: "Throat / Regional sound" },
];

export const GURMUKHI_MATRAS: GurmukhiMatra[] = [
  { id: "mukta", symbol: "", name: "Mukta (Inherent a)", gurmukhiName: "ਮੁਕਤਾ", soundCue: "Short 'a' (no mark)", placement: "Inherent after consonant", exampleWithKakka: "ਕਰ", exampleTranslit: "Kar" },
  { id: "kanna", symbol: "ਾ", name: "Kanna (aa)", gurmukhiName: "ਕੰਨਾ", soundCue: "Long 'aa' as in 'father'", placement: "Right vertical half-bar", exampleWithKakka: "ਕਾ", exampleTranslit: "Kaa" },
  { id: "sihari", symbol: "ਿ", name: "Sihari (short i)", gurmukhiName: "ਸਿਹਾਰੀ", soundCue: "Short 'i' as in 'sit' (pronounced AFTER its consonant)", placement: "Written BEFORE consonant", exampleWithKakka: "ਕਿ", exampleTranslit: "Ki" },
  { id: "bihari", symbol: "ੀ", name: "Bihari (long ee)", gurmukhiName: "ਬਿਹਾਰੀ", soundCue: "Long 'ee' as in 'tree'", placement: "Written AFTER consonant", exampleWithKakka: "ਕੀ", exampleTranslit: "Kee" },
  { id: "aunkar", symbol: "ੁ", name: "Aunkar (short u)", gurmukhiName: "ਔਂਕੜ", soundCue: "Short 'u' as in 'put' (in Gurbani also marks masculine singular noun)", placement: "Single stroke BELOW consonant", exampleWithKakka: "ਕੁ", exampleTranslit: "Ku" },
  { id: "dulainkar", symbol: "ੂ", name: "Dulainkar (long oo)", gurmukhiName: "ਦੁਲੈਂਕੜ", soundCue: "Long 'oo' as in 'moon'", placement: "Double stroke BELOW consonant", exampleWithKakka: "ਕੂ", exampleTranslit: "Koo" },
  { id: "lavan", symbol: "ੇ", name: "Lavan (e / ay)", gurmukhiName: "ਲਾਂ", soundCue: "Long 'ay' as in 'day'", placement: "Single angled stroke ABOVE", exampleWithKakka: "ਕੇ", exampleTranslit: "Ke" },
  { id: "dulavan", symbol: "ੈ", name: "Dulavan (ai / ae)", gurmukhiName: "ਦੁਲਾਂ", soundCue: "Open 'ai' as in 'had/said'", placement: "Double stroke ABOVE", exampleWithKakka: "ਕੈ", exampleTranslit: "Kai" },
  { id: "hora", symbol: "ੋ", name: "Hora (o)", gurmukhiName: "ਹੋੜਾ", soundCue: "Rounded 'o' as in 'go'", placement: "Curved roof ABOVE", exampleWithKakka: "ਕੋ", exampleTranslit: "Ko" },
  { id: "kanaura", symbol: "ੌ", name: "Kanaura (au)", gurmukhiName: "ਕਨੌੜਾ", soundCue: "Open 'au' as in 'law'", placement: "Curved hook + side line ABOVE", exampleWithKakka: "ਕੌ", exampleTranslit: "Kau" },
];

export const GURMUKHI_VOCABULARY: GurmukhiVocabEntry[] = [
  { id: "v-1", level: "beginner", word: "ੴ ਸਤਿ ਨਾਮੁ", translit: "Ik Onkar Sat Naam", meaning: "One Universal Creator, Eternal Truth is the Name", context: "Opening of Mool Mantar (SGGS Ang 1)" },
  { id: "v-2", level: "beginner", word: "ਸੰਗਤ", translit: "Sangat", meaning: "Holy congregation / community in fellowship", context: "Core Sikh institution" },
  { id: "v-3", level: "beginner", word: "ਸੇਵਾ", translit: "Seva", meaning: "Selfless, joyful service to humanity", context: "Everyday Gurmat practice" },
  { id: "v-4", level: "beginner", word: "ਕਿਰਤ", translit: "Kirat", meaning: "Honest, ethical livelihood", context: "Kartarpur Pillar" },
  { id: "v-5", level: "beginner", word: "ਵੰਡ ਛਕਣਾ", translit: "Vand Chhakna", meaning: "Sharing what one earns with those in need", context: "Kartarpur Pillar" },
  { id: "v-6", level: "intermediate", word: "ਰਹਾਉ", translit: "Rahao", meaning: "Pause — the central thematic verse of a Shabad", context: "Crucial structural marker in Gurbani grammar" },
  { id: "v-7", level: "intermediate", word: "ਹੁਕਮੁ", translit: "Hukam", meaning: "Divine Cosmic Order; ending aunkar marks singular masculine noun", context: "Japji Sahib Pauri 1–2" },
  { id: "v-8", level: "intermediate", word: "ਬਿਬੇਕ ਬੁਧਿ", translit: "Bibek Budhi", meaning: "Discriminating wisdom between truth and illusion", context: "Gurmat philosophy & Vichaar" },
  { id: "v-9", level: "intermediate", word: "ਨਿਰਭਉ ਨਿਰਵੈਰੁ", translit: "Nirbhau Nirvair", meaning: "Without fear, without enmity", context: "Mool Mantar (Ang 1)" },
  { id: "v-10", level: "intermediate", word: "ਪੋਥੀ ਪਰਮੇਸਰ ਕਾ ਥਾਨੁ", translit: "Pothi Parmesar Ka Thaan", meaning: "The Sacred Scripture is the Abode of the Transcendent Divine", context: "Guru Arjan Dev Ji (Ang 1226)" },
];

export const GURMUKHI_PASSAGES: ReadingPassage[] = [
  {
    id: "pass-beg-1",
    level: "beginner",
    title: "Pawan Guru Pani Pita (Closing Salok of Japji Sahib)",
    gurmukhi: "ਪਵਣੁ ਗੁਰੂ ਪਾਣੀ ਪਿਤਾ ਮਾਤਾ ਧਰਤਿ ਮਹਤੁ ॥",
    translit: "Pavan Guru Paani Pitaa Maataa Dharat Mahat ||",
    translation: "Air is the Guru, Water is the Father, and Earth is the Great Mother of all.",
    source: "Sri Guru Granth Sahib Ji • Ang 8 (Guru Nanak Dev Ji)",
    question: "In this famous line, how is Water described in the natural order?",
    options: ["Water is the Father", "Earth is the Guru", "Air is the Great Mother"],
    correctIndex: 0,
  },
  {
    id: "pass-int-1",
    level: "intermediate",
    title: "Sabhe Saanjhiwal Sadain (Inclusive Grace)",
    gurmukhi: "ਸਭੇ ਸਾਝੀਵਾਲ ਸਦਾਇਨਿ ਤੂੰ ਕਿਸੈ ਨ ਦਿਸਹਿ ਬਾਹਰਾ ਜੀਉ ॥",
    translit: "Sabhe Saanjheevaal Sadaain Too(n) Kisai Na Disahi Baahraa Jeeo ||",
    translation: "All are called equal partners in Your grace; You look upon none as an outsider, O Beloved.",
    source: "Sri Guru Granth Sahib Ji • Ang 97 (Raag Majh, Guru Arjan Dev Ji)",
    question: "What does the Gurmukhi word 'ਸਾਂਝੀਵਾਲ' (Saanjheevaal) convey?",
    options: ["Equal co-sharers / partners", "Ritual fasting rules", "Monastic isolation"],
    correctIndex: 0,
  },
];

export const GURMUKHI_PROGRESS_STORAGE_KEY = "learnsikhi_gurmukhi_progress_v1";
