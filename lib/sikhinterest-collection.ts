import type { SikhInterestCategoryId } from "@/lib/sikhinterest";

export interface CuratedMuseumArtworkSeed {
  id: string;
  title: string;
  description: string;
  commonsFilename: string;
  creator: string;
  sourceCredit: string;
  licence: "Public domain reproduction (Wikimedia Commons)" | "CC0 1.0 Universal";
  dateLabel: string;
  provenancePlace: string;
  captionReviewHeld: boolean;
  category: Exclude<SikhInterestCategoryId, "all" | "community">;
  subjects: string[];
  aspectWeight: number;
}

export function buildCommonsFilePathUrl(filename: string): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(
    filename
  )}?width=1200`;
}

export function buildCommonsFileSourceUrl(filename: string): string {
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(
    filename.replace(/ /g, "_")
  )}`;
}

/**
 * 22 additional authentic, live-verified Public Domain and CC0 works sourced from
 * Wikimedia Commons and institutional open-access museum collections (V&A, Met
 * Museum, Cleveland Museum of Art, Royal Collection Trust, Wellcome Collection,
 * Asian Art Museum, Musee Albert-Kahn, Princess Bamba Collection, Schoyen
 * Collection, and Bhai Kahn Singh Nabha's 1930 Mahan Kosh).
 *
 * Every filename, licence, dimensions ratio, and institutional credit below was
 * checked against the Wikimedia Commons API on 2026-12-21 (HTTP 200).
 */
export const SIKHINTEREST_MUSEUM_ARTWORKS: CuratedMuseumArtworkSeed[] = [
  {
    id: "exhibit-si-akal-takht-simpson-1864",
    title: "Akal Boonga (Akal Takht) at Sri Harmandir Sahib, Amritsar",
    description:
      "Watercolour view titled 'Akal Boonga at the Golden Temple, Umritsar' painted during William Simpson's travels in Punjab.",
    commonsFilename:
      "Watercolour painting titled 'Akal Boonga (Akal Bunga, known today as the Akal Takht) at the Golden temple. Umritsar (Amritsar). Punjaub (Punjab)', painted in 1864 by William Simpson.jpg",
    creator: "William Simpson",
    sourceCredit:
      "William Simpson · Victoria and Albert Museum, London · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "1864",
    provenancePlace: "Amritsar · Victoria and Albert Museum, London",
    captionReviewHeld: false,
    category: "architecture",
    subjects: ["amritsar", "akal-takht", "watercolour", "architecture", "19th-century"],
    aspectWeight: 0.65,
  },
  {
    id: "exhibit-si-golden-temple-woodcut-1870s",
    title: "The Golden Temple at Amritsar (Woodcut Print)",
    description:
      "19th-century print on paper depicting Sri Harmandir Sahib and the Amrit Sarovar from the Victoria and Albert Museum collection.",
    commonsFilename: "Golden Temple on paper, circa 1870's.jpg",
    creator: "Artist unknown (documented)",
    sourceCredit:
      "Artist unknown · Victoria and Albert Museum, London (Acc. O79118) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1870s",
    provenancePlace: "Amritsar · Victoria and Albert Museum, London",
    captionReviewHeld: false,
    category: "architecture",
    subjects: ["amritsar", "darbar-sahib", "woodcut", "architecture", "19th-century"],
    aspectWeight: 0.75,
  },
  {
    id: "exhibit-si-golden-temple-bourne-1880s",
    title: "Sri Harmandir Sahib, Amritsar (Albumen Print)",
    description:
      "Early albumen photograph of Sri Harmandir Sahib reflected across the Amrit Sarovar, produced by Bourne & Shepherd.",
    commonsFilename:
      "An albumen photograph of the Golden Temple by Bourne & Shepherd, ca.1880's.jpg",
    creator: "Bourne & Shepherd (Samuel Bourne)",
    sourceCredit:
      "Bourne & Shepherd · Albumen print · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Late 19th century (dated c. 1860s–1880s on archive record)",
    provenancePlace: "Amritsar, Punjab",
    captionReviewHeld: false,
    category: "photography",
    subjects: ["amritsar", "darbar-sahib", "albumen", "photography", "19th-century"],
    aspectWeight: 0.72,
  },
  {
    id: "exhibit-si-anandpur-sahib-frith",
    title: "The Sikh Town of Anandpur Sahib, Punjab",
    description:
      "Archival photograph titled 'The Sikh Town of Anundpore, Punjaub' held in the Victoria and Albert Museum photography collection.",
    commonsFilename: "Anandpur Sahib in the latter half of the 19th century.jpg",
    creator: "Francis Frith studio (listed as 'Francis Firth' on Commons record)",
    sourceCredit:
      "Francis Frith studio · Victoria and Albert Museum, London (Acc. O214397) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1850s–1870s",
    provenancePlace: "Anandpur Sahib · Victoria and Albert Museum, London",
    captionReviewHeld: false,
    category: "photography",
    subjects: ["anandpur", "punjab", "photography", "19th-century"],
    aspectWeight: 0.77,
  },
  {
    id: "exhibit-si-hazur-sahib-1880",
    title: "Takht Sachkhand Sri Hazur Sahib, Nanded",
    description:
      "Early archival photograph of Takht Sachkhand Sri Hazur Sahib, later published in Bhai Kahn Singh Nabha's Mahan Kosh (1930).",
    commonsFilename: "Photograph of Takht Hazur Sahib, circa 1880.jpg",
    creator: "Photographer unknown (documented)",
    sourceCredit:
      "Photographer unknown · Published in Mahan Kosh (1930) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1880 (dating held for review)",
    provenancePlace: "Nanded, Maharashtra",
    captionReviewHeld: true,
    category: "photography",
    subjects: ["hazur-sahib", "takht", "photography", "19th-century"],
    aspectWeight: 0.72,
  },
  {
    id: "exhibit-si-samadhi-ranjit-singh-1914",
    title: "Samadhi of Maharaja Ranjit Singh, Lahore (1914 Autochrome)",
    description:
      "Early true-colour autochrome photograph of the Samadhi of Maharaja Ranjit Singh in Lahore, captured by Stéphane Passet for the Albert-Kahn archive.",
    commonsFilename:
      'True-colour photograph - Lahore, India (now Pakistan) in 1914 - The Samadhi (mausoleum) of Ranjit Singh, "Sher-e-Punjab" ("the Lion of Punjab"), Maharajah of Punjab and the Sikh Empire (1780-1839) 01.jpg',
    creator: "Stéphane Passet",
    sourceCredit:
      "Stéphane Passet · Musée Albert-Kahn, Boulogne-Billancourt · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1914",
    provenancePlace: "Lahore · Musée Albert-Kahn",
    captionReviewHeld: false,
    category: "photography",
    subjects: ["lahore", "ranjit-singh", "autochrome", "photography"],
    aspectWeight: 1.35,
  },
  {
    id: "exhibit-si-samadhi-watercolour-1860",
    title: "Mausoleum (Samadhi) of Maharaja Ranjit Singh, Lahore",
    description:
      "19th-century watercolour plate depicting the domes and architectural facade of the Samadhi of Maharaja Ranjit Singh in Lahore.",
    commonsFilename:
      "Mausoleum (Samadhi) of Ranjit Singh in Lahore, a watercolor, ca.1860.jpg",
    creator: "Lumsden & Co.",
    sourceCredit: "Lumsden & Co. · Watercolour plate · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1860",
    provenancePlace: "Lahore, Punjab",
    captionReviewHeld: false,
    category: "architecture",
    subjects: ["lahore", "ranjit-singh", "watercolour", "architecture", "19th-century"],
    aspectWeight: 0.72,
  },
  {
    id: "exhibit-si-schoyen-ggs-folio",
    title: "Sri Guru Granth Sahib Ji Manuscript Copy (Schøyen Collection)",
    description:
      "19th-century manuscript copy of Sri Guru Granth Sahib Ji (following the 1704 CE recension) preserved in the Schøyen Collection, Norway.",
    commonsFilename:
      "19th century manuscript copy, 1704 CE Guru Granth Sahib, Schoyen Collection Norway.jpg",
    creator: "Scribe unknown · Photo by Ms Sarah Welch",
    sourceCredit:
      "Scribe unknown · Photo by Ms Sarah Welch · Schøyen Collection, Norway · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "19th-century manuscript copy",
    provenancePlace: "Schøyen Collection, Norway",
    captionReviewHeld: false,
    category: "manuscript",
    subjects: ["manuscript", "gurmukhi", "calligraphy", "19th-century"],
    aspectWeight: 0.75,
  },
  {
    id: "exhibit-si-illuminated-ggs-folio-19c",
    title: "Illuminated Folio of Sri Guru Granth Sahib Ji",
    description:
      "Finely illuminated and bordered Gurmukhi manuscript folio from a 19th-century Sri Guru Granth Sahib Ji volume.",
    commonsFilename:
      "Elaborately illuminated and decorated folio of a Guru Granth Sahib manuscript, circa early-to-mid 19th century.jpg",
    creator: "Scribe and illuminator unknown (documented)",
    sourceCredit:
      "Unknown scribe and illuminator · Archival reproduction · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa early-to-mid 19th century (dating held for review)",
    provenancePlace: "Punjab (specific collection held for review)",
    captionReviewHeld: true,
    category: "manuscript",
    subjects: ["manuscript", "gurmukhi", "calligraphy", "naqqashi", "19th-century"],
    aspectWeight: 0.92,
  },
  {
    id: "exhibit-si-mahan-kosh-manuscripts-1930",
    title: "Historic Gurmukhi Manuscripts Plate from Mahan Kosh",
    description:
      "Archival printed plate from Bhai Kahn Singh Nabha's first edition of Mahan Kosh (1930, Vol. 2) reproducing early Gurmukhi manuscript folios.",
    commonsFilename:
      "Photographs of old Gurmukhi texts, specifically a Guru Granth Sahib manuscript and the Colebrooke Janamsakhi, as published in the Mahan Kosh (1930).jpg",
    creator: "Published by Bhai Kahn Singh Nabha",
    sourceCredit:
      "Bhai Kahn Singh Nabha · Mahan Kosh, 1st ed. Vol. 2 (1930) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Published 1930 (earlier manuscripts)",
    provenancePlace: "Punjab · Mahan Kosh Vol. 2",
    captionReviewHeld: false,
    category: "literature",
    subjects: ["gurmukhi", "manuscript", "janamsakhi", "literature"],
    aspectWeight: 1.5,
  },
  {
    id: "exhibit-si-ranjit-singh-schoefft-darbar",
    title: "Maharaja Ranjit Singh at Sri Harmandir Sahib",
    description:
      "Oil painting by August Theodor Schoefft depicting Maharaja Ranjit Singh seated in the precinct of Sri Harmandir Sahib listening to recitation.",
    commonsFilename:
      "Ranjit Singh at Harmandir Sahib - August Schoefft - Vienna 1850 - Princess Bamba Collection - Lahore Fort.jpg",
    creator: "August Theodor Schoefft",
    sourceCredit:
      "August Theodor Schoefft · Princess Bamba Collection, Lahore Fort · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1850",
    provenancePlace: "Amritsar (depicted) · Lahore Fort",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["amritsar", "lahore", "ranjit-singh", "darbar-sahib", "painting", "19th-century"],
    aspectWeight: 0.61,
  },
  {
    id: "exhibit-si-ranjit-singh-eden-1844",
    title: "Portrait of Maharaja Ranjit Singh",
    description:
      "Lithograph portrait of Maharaja Ranjit Singh published in Emily Eden's 'Portraits of the Princes and People of India' (London, 1844).",
    commonsFilename:
      "A portrait of Ranjit Singh, Maharaja of the Punjab, by Emily Eden, London, circa 1844.jpg",
    creator: "Emily Eden",
    sourceCredit:
      "Emily Eden · Portraits of the Princes and People of India (1844) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "1844",
    provenancePlace: "Lahore (subject) · London (publication)",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["lahore", "ranjit-singh", "portraiture", "painting", "19th-century"],
    aspectWeight: 1.32,
  },
  {
    id: "exhibit-si-ranjit-singh-auckland-wellcome",
    title: "Maharaja Ranjit Singh and George Eden, Earl of Auckland",
    description:
      "19th-century watercolour painting showing Maharaja Ranjit Singh alongside George Eden, 1st Earl of Auckland, from the Wellcome Collection.",
    commonsFilename:
      "Watercolour painting of Maharaja Ranjit Singh (left) and George Eden, 1st Earl of Auckland (right).jpg",
    creator: "Artist unknown (documented)",
    sourceCredit:
      "Artist unknown · Wellcome Collection, London (ngkmtfnq) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "19th century",
    provenancePlace: "Punjab · Wellcome Collection, London",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["ranjit-singh", "watercolour", "portraiture", "painting", "19th-century"],
    aspectWeight: 0.69,
  },
  {
    id: "exhibit-si-sher-singh-horseback-aam",
    title: "Maharaja Sher Singh on Horseback with Attendants",
    description:
      "Miniature painting depicting Maharaja Sher Singh on horseback accompanied by attendants including an Akali-Nihang, in the Asian Art Museum collection.",
    commonsFilename:
      "Miniature painting of Maharaja Sher Singh on horseback with attendants (including an Akali-Nihang), ca.1830–1840.jpg",
    creator: "Artist unknown (documented)",
    sourceCredit:
      "Artist unknown · Asian Art Museum, San Francisco · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1830–1840",
    provenancePlace: "Lahore · Asian Art Museum, San Francisco",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["lahore", "khalsa", "portraiture", "painting", "19th-century"],
    aspectWeight: 1.15,
  },
  {
    id: "exhibit-si-akalis-eden-1844",
    title: "Akalis (Nihangs) from Portraits of the Princes and People of India",
    description:
      "Hand-coloured lithograph plate titled 'Akalees' from Emily Eden's 1844 portfolio documenting 19th-century Sikh warriors in Punjab.",
    commonsFilename:
      '“Akalees (Akalis)”, from "Portraits of the Princes and People of India”, by Emily Eden, 1844.png',
    creator: "Emily Eden (lithograph plate)",
    sourceCredit:
      "Emily Eden · Portraits of the Princes and People of India (1844), Kapany Collection · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "Circa 1844",
    provenancePlace: "Punjab · Kapany Collection reproduction",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["khalsa", "punjab", "painting", "19th-century"],
    aspectWeight: 1.37,
  },
  {
    id: "exhibit-si-duleep-singh-winterhalter-1854",
    title: "Portrait of Maharaja Duleep Singh",
    description:
      "Full-length oil portrait of Maharaja Duleep Singh painted by Franz Xaver Winterhalter in 1854 and held in the Royal Collection.",
    commonsFilename:
      "Franz Xaver Winterhalter (1805-73) - The Maharaja Duleep Singh (1838-93) - RCIN 403843 - Royal Collection.jpg",
    creator: "Franz Xaver Winterhalter",
    sourceCredit:
      "Franz Xaver Winterhalter · Royal Collection Trust (RCIN 403843) · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "1854",
    provenancePlace: "London · Royal Collection Trust",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["duleep-singh", "portraiture", "painting", "19th-century"],
    aspectWeight: 1.86,
  },
  {
    id: "exhibit-si-jind-kaur-richmond-1863",
    title: "Portrait of Maharani Jind Kaur",
    description:
      "1863 portrait painting of Maharani Jind Kaur (Rani Jindan), mother of Maharaja Duleep Singh, by George Richmond.",
    commonsFilename: "Maharani Jind Kaur.jpg",
    creator: "George Richmond",
    sourceCredit: "George Richmond · Archival reproduction · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    dateLabel: "1863",
    provenancePlace: "London (painted)",
    captionReviewHeld: false,
    category: "painting",
    subjects: ["jind-kaur", "portraiture", "painting", "19th-century"],
    aspectWeight: 1.36,
  },
  {
    id: "exhibit-si-taus-met",
    title: "Taus (Mayuri) Bowed String Instrument",
    description:
      "19th-century peacock-shaped bowed string instrument (taus / mayuri) preserved in the Metropolitan Museum of Art Open Access collection.",
    commonsFilename: "Taūs (mayuri) - MET MI89.4.163.jpg",
    creator: "Maker unknown (documented)",
    sourceCredit:
      "Maker unknown · Metropolitan Museum of Art, New York (Acc. 89.4.163) · CC0",
    licence: "CC0 1.0 Universal",
    dateLabel: "19th century",
    provenancePlace: "South Asia · Metropolitan Museum of Art, New York",
    captionReviewHeld: false,
    category: "instrument",
    subjects: ["kirtan", "taus", "instrument", "19th-century"],
    aspectWeight: 0.66,
  },
  {
    id: "exhibit-si-rabab-met",
    title: "North Indian Rabab",
    description:
      "Late 19th-century North Indian rabab stringed instrument from the Metropolitan Museum of Art Open Access collection.",
    commonsFilename:
      "Rabab ca. 1885 Indian (north), Metropolitan Museum of Art.jpg",
    creator: "Maker unknown (documented)",
    sourceCredit:
      "Maker unknown · Metropolitan Museum of Art, New York · CC0",
    licence: "CC0 1.0 Universal",
    dateLabel: "Circa 1885",
    provenancePlace: "North India · Metropolitan Museum of Art, New York",
    captionReviewHeld: false,
    category: "instrument",
    subjects: ["kirtan", "rabab", "instrument", "19th-century"],
    aspectWeight: 1.48,
  },
  {
    id: "exhibit-si-quoit-met",
    title: "17th-Century Indian Steel Quoit (Chakram)",
    description:
      "Steel throwing quoit (chakram) catalogued as 17th-century Indian arms and armour in the Metropolitan Museum of Art Open Access collection.",
    commonsFilename: "Quoit MET 36.25.2881 001July2014.jpg",
    creator: "Maker unknown (documented)",
    sourceCredit:
      "Maker unknown · Metropolitan Museum of Art, New York (Acc. 36.25.2881) · CC0",
    licence: "CC0 1.0 Universal",
    dateLabel: "17th century",
    provenancePlace: "India · Metropolitan Museum of Art, New York",
    captionReviewHeld: false,
    category: "literature",
    subjects: ["khalsa", "arms-heritage", "museum"],
    aspectWeight: 0.67,
  },
  {
    id: "exhibit-si-phulkari-shawl-cleveland",
    title: "Punjab Phulkari Embroidered Head Shawl",
    description:
      "19th-century embroidered Punjabi head shawl (phulkari) in silk thread on cotton from the Cleveland Museum of Art Open Access collection.",
    commonsFilename:
      'India, Punjab, 19th century - Head Shawl ("Phulkari") - 1940.595 - Cleveland Museum of Art.jpg',
    creator: "Maker unknown (documented)",
    sourceCredit:
      "Maker unknown · Cleveland Museum of Art (Acc. 1940.595) · CC0",
    licence: "CC0 1.0 Universal",
    dateLabel: "19th century",
    provenancePlace: "Punjab · Cleveland Museum of Art",
    captionReviewHeld: false,
    category: "textile",
    subjects: ["punjab", "phulkari", "textile", "19th-century"],
    aspectWeight: 0.57,
  },
  {
    id: "exhibit-si-phulkari-hanging-cleveland",
    title: "Punjab Phulkari Embroidered Hanging",
    description:
      "Late 19th-century phulkari embroidered textile hanging from Punjab in the Cleveland Museum of Art Open Access collection.",
    commonsFilename:
      "India, Punjab, Late 19th century - Hanging (Phulkari work) - 1942.367 - Cleveland Museum of Art.jpg",
    creator: "Maker unknown (documented)",
    sourceCredit:
      "Maker unknown · Cleveland Museum of Art (Acc. 1942.367) · CC0",
    licence: "CC0 1.0 Universal",
    dateLabel: "Late 19th century",
    provenancePlace: "Punjab · Cleveland Museum of Art",
    captionReviewHeld: false,
    category: "textile",
    subjects: ["punjab", "phulkari", "textile", "19th-century"],
    aspectWeight: 1.61,
  },
];
