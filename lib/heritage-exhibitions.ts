/**
 * Curated Digital Heritage Exhibition catalogue across all 6 heritage domains,
 * mapped cleanly to `ResearchCollectionItem` for direct `<ManuscriptViewer />`
 * inspection without duplicating viewer or research infrastructure.
 */

import type { ResearchCollectionItem } from "@/lib/research-studio";

export type HeritageExhibitCategory =
  | "all"
  | "manuscript"
  | "painting"
  | "photography"
  | "instrument"
  | "architecture"
  | "literature";

export const HERITAGE_EXHIBIT_CATEGORIES: {
  id: HeritageExhibitCategory;
  label: string;
}[] = [
  { id: "all", label: "All Exhibits" },
  { id: "manuscript", label: "Puratan Manuscripts" },
  { id: "painting", label: "Historical Paintings" },
  { id: "photography", label: "Historical Photography" },
  { id: "instrument", label: "Traditional Instruments" },
  { id: "architecture", label: "Architecture" },
  { id: "literature", label: "Literature & Artefacts" },
];

export interface HeritageExhibitRecord {
  id: string;
  category: Exclude<HeritageExhibitCategory, "all">;
  dateLabel: string;
  provenancePlace: string;
  item: ResearchCollectionItem;
}

export const HERITAGE_EXHIBITION_ITEMS: HeritageExhibitRecord[] = [
  {
    id: "ex-kartarpur-folio",
    category: "manuscript",
    dateLabel: "18th–19th Century Folio Tradition (f. 1604 CE)",
    provenancePlace: "Sri Darbar Sahib / Amritsar Tradition",
    item: {
      id: "ex-kartarpur-folio",
      kind: "manuscript",
      title: "Illuminated Sri Guru Granth Sahib Ji Manuscript Folio",
      folder: "Puratan Manuscripts",
      summary:
        "Illuminated Gurmukhi codex folio displaying gold-work floral borders (naqqashi) and formal scribe calligraphy preserved in the Sri Darbar Sahib tradition.",
      gurmukhi_text: "ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ",
      translation:
        "Opening invocation of Sri Guru Granth Sahib Ji preserved uniformly across illuminated historical birs.",
      transcription_note:
        "Opening text shown as a reference alongside a photographed illuminated manuscript folio.",
      image_url:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib,_Amritsar_02.jpg?width=1200",
      source_url:
        "https://commons.wikimedia.org/wiki/File:Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib,_Amritsar_02.jpg",
      source_attribution: "Artist unknown • Sri Darbar Sahib manuscript, via Wikimedia Commons",
      source_classification: "primary",
      claim_status: "verified_fact",
      copyright_status: "Public domain reproduction (Wikimedia Commons)",
      ocr_status: "none",
      tags: ["manuscript", "calligraphy", "naqqashi", "sggs"],
      citations: [
        {
          id: "cit-man-1",
          type: "manuscript",
          title: "Illuminated Sri Guru Granth Sahib Manuscript",
          publisher: "Sri Darbar Sahib / Wikimedia Commons Archive",
          source_classification: "primary",
          claim_status: "verified_fact",
        },
      ],
      annotations: [],
      added_at: "2026-12-07T00:00:00Z",
    },
  },
  {
    id: "ex-khalsa-1699",
    category: "painting",
    dateLabel: "c. 19th Century Pahari / Sikh School Depiction (1699 Event)",
    provenancePlace: "Anandpur Sahib / Punjab Plains Tradition",
    item: {
      id: "ex-khalsa-1699",
      kind: "photograph",
      title: "Establishment of the Khalsa Order at Anandpur Sahib (1699)",
      folder: "Historical Paintings",
      summary:
        "19th-century historical painting depicting Guru Gobind Singh Ji and Mata Sahib Kaur / Mata Jito Ji preparing Amrit for the Panj Pyare during Vaisakhi 1699.",
      transcription_note:
        "Represents devotional memory and Pahari-Sikh atelier portraiture; cross-checked alongside Kavi Sainapati's early testimony in Sri Gur Sobha.",
      image_url:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20establishment%20of%20the%20Khalsa%20order%20and%20Panj%20Piare%20institution%20by%20Guru%20Gobind%20Singh%20and%20Mata%20Jito%20at%20Anandpur%20in%201699%2C%20circa%2019th%20century.jpg?width=1200",
      source_url:
        "https://commons.wikimedia.org/wiki/File:Painting_of_the_establishment_of_the_Khalsa_order_and_Panj_Piare_institution_by_Guru_Gobind_Singh_and_Mata_Jito_at_Anandpur_in_1699,_circa_19th_century.jpg",
      source_attribution: "Artist unknown • Wikimedia Commons",
      source_classification: "secondary",
      claim_status: "scholarly_interpretation",
      copyright_status: "Public domain reproduction (Wikimedia Commons)",
      ocr_status: "none",
      tags: ["painting", "khalsa", "1699", "anandpur"],
      citations: [
        {
          id: "cit-paint-1",
          type: "historical_archive",
          title: "Sri Gur Sobha & Vaisakhi 1699 Iconography",
          author: "Kavi Sainapati / Museum Visual Record",
          source_classification: "secondary",
          claim_status: "scholarly_interpretation",
        },
      ],
      annotations: [],
      added_at: "2026-12-07T00:00:00Z",
    },
  },
  {
    id: "ex-darbar-sahib-arch",
    category: "architecture",
    dateLabel: "c. Late 19th Century Architectural View (Est. 1588–1604 CE)",
    provenancePlace: "Sri Harmandir Sahib, Amritsar",
    item: {
      id: "ex-darbar-sahib-arch",
      kind: "photograph",
      title: "Sri Harmandir Sahib & Amrit Sarovar Sacred Complex",
      folder: "Architecture",
      summary:
        "Four-doored sanctum set at the centre of the Amrit Sarovar symbolising hospitality to all four directions and social groups, connected via the Darshani Deori causeway.",
      transcription_note:
        "Cornerstone tradition linked to Guru Arjan Dev Ji and Mian Mir; gilded canopy and marbled inlay refined in early 19th-century Sarkar-i-Khalsa patronage.",
      image_url:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20Golden%20Temple%2C%20Amritsar%2C%20circa%20late-19th%20century.png?width=1200",
      source_url:
        "https://commons.wikimedia.org/wiki/File:Painting_of_the_Golden_Temple,_Amritsar,_circa_late-19th_century.png",
      source_attribution: "Artist unknown • Roseberys, via Wikimedia Commons",
      source_classification: "secondary",
      claim_status: "verified_fact",
      copyright_status: "Public Domain Mark 1.0 (Wikimedia Commons)",
      ocr_status: "none",
      tags: ["architecture", "amritsar", "harmandir-sahib"],
      citations: [
        {
          id: "cit-arch-1",
          type: "academic_book",
          title: "The Golden Temple: History, Art and Architecture",
          author: "P. S. Arshi",
          year: "1989",
          source_classification: "secondary",
          claim_status: "verified_fact",
        },
      ],
      annotations: [],
      added_at: "2026-12-07T00:00:00Z",
    },
  },
  {
    id: "ex-rabab-1680",
    category: "instrument",
    dateLabel: "c. 1680 CE Miniature Atelier",
    provenancePlace: "Punjab / Mughal-Era Patronage",
    item: {
      id: "ex-rabab-1680",
      kind: "photograph",
      title: "Puratan Rabab & Tanti Saaj Tradition with Guru Nanak Dev Ji",
      folder: "Traditional Instruments",
      summary:
        "Historical miniature depicting Guru Nanak Dev Ji listening to classical string accompaniment—testifying to the centrality of the Rabab, Bhai Mardana Ji, and string instrumentation in early Kirtan.",
      transcription_note:
        "Classical Sikh instrumentation pairs Tanti Saaj string instruments (Rabab, Taus, Saranda, Dilruba) with Jori-Pakhawaj percussion according to the 31 Raags.",
      image_url:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Nanak%20listening%20to%20musicians,%20circa%201680.jpg?width=1200",
      source_url:
        "https://commons.wikimedia.org/wiki/File:Miniature_painting_of_Guru_Nanak_listening_to_musicians,_circa_1680.jpg",
      source_attribution: "Artist unknown • UK Punjab Heritage Association lecture, via Wikimedia Commons",
      source_classification: "primary",
      claim_status: "verified_fact",
      copyright_status: "Public domain reproduction (Wikimedia Commons)",
      ocr_status: "none",
      tags: ["instrument", "rabab", "kirtan", "tanti-saaj"],
      citations: [
        {
          id: "cit-inst-1",
          type: "historical_archive",
          title: "Puratan Gurmat Sangeet Instrumentation Archive",
          year: "c. 1680",
          source_classification: "primary",
          claim_status: "verified_fact",
        },
      ],
      annotations: [],
      added_at: "2026-12-07T00:00:00Z",
    },
  },
  {
    id: "ex-guru-arjan-painting",
    category: "photography",
    dateLabel: "Historical Portraiture & Photographic Reproduction Archive",
    provenancePlace: "Amritsar / Lahore Collections",
    item: {
      id: "ex-guru-arjan-painting",
      kind: "photograph",
      title: "Sri Guru Arjan Dev Ji — Archival Atelier Reproduction",
      folder: "Historical Photography",
      summary:
        "Archival photographic preservation of traditional Lahori/Amritsari portraiture documenting Sikh visual heritage passed into early 20th-century museum and book plates.",
      transcription_note:
        "Later Sikh portraiture conveys reverence and historical continuity rather than contemporary life-portraits; examine alongside Adi Granth historical documents.",
      image_url:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Guru%20Arjan%20painting.jpg?width=1200",
      source_url: "https://commons.wikimedia.org/wiki/File:Guru_Arjan_painting.jpg",
      source_attribution: "Reproduced in Atsushi Ikeda, Sikh Research Journal (2019), via Wikimedia Commons",
      source_classification: "secondary",
      claim_status: "scholarly_interpretation",
      copyright_status: "Public domain reproduction (Wikimedia Commons)",
      ocr_status: "none",
      tags: ["photography", "portraiture", "archive"],
      citations: [
        {
          id: "cit-photo-1",
          type: "historical_archive",
          title: "Sikh Portrait & Archival Photographic Plate Collection",
          source_classification: "secondary",
          claim_status: "scholarly_interpretation",
        },
      ],
      annotations: [],
      added_at: "2026-12-07T00:00:00Z",
    },
  },
  {
    id: "ex-sri-gur-sobha-lit",
    category: "literature",
    dateLabel: "Mid-19th Century Illustrated Chronicle Context (Texts f. c. 1711 CE)",
    provenancePlace: "Punjab Plains Archive",
    item: {
      id: "ex-sri-gur-sobha-lit",
      kind: "granth",
      title: "Sri Gur Sobha & Tenth Guru Historical Literature Exhibit",
      folder: "Literature & Artefacts",
      summary:
        "Paired exhibition highlighting Guru Gobind Singh Ji's courtly chronicles (Sri Gur Sobha by Kavi Sainapati, Chandi Di Vaar, Zafarnama) and historical Sikh miniature illustration.",
      gurmukhi_text: "ਤਹੀ ਪ੍ਰਕਾਸ਼ ਹਮਾਰਾ ਭਯੋ ॥ ਪਟਨਾ ਸ਼ਹਰ ਵਿਖੈ ਭਵ ਲਯੋ ॥",
      translation:
        "Verse preserved in classical Sikh historical literature recounting Guru Gobind Singh Ji's birth in Patna Sahib.",
      transcription_note:
        "Essential primary literature for Khalsa Rehat and late Guru-period chronology; compare alongside Bhai Kahn Singh Nabha's Mahan Kosh (1930).",
      image_url:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Gobind%20Singh%20on%20horseback%2C%20Punjab%20Plains%2C%20mid-19th%20century.jpg?width=1200",
      source_url:
        "https://commons.wikimedia.org/wiki/File:Miniature_painting_of_Guru_Gobind_Singh_on_horseback,_Punjab_Plains,_mid-19th_century.jpg",
      source_attribution: "Artist unknown • Christie’s, via Wikimedia Commons",
      source_classification: "primary",
      claim_status: "verified_fact",
      copyright_status: "Public domain reproduction (Wikimedia Commons)",
      ocr_status: "none",
      tags: ["literature", "sri-gur-sobha", "history", "manuscript"],
      citations: [
        {
          id: "cit-lit-1",
          type: "puratan_granth",
          title: "Sri Gur Sobha (Ed. Dr. Ganda Singh)",
          author: "Kavi Sainapati",
          publisher: "Punjabi University Patiala",
          source_classification: "primary",
          claim_status: "verified_fact",
        },
      ],
      annotations: [],
      added_at: "2026-12-07T00:00:00Z",
    },
  },
];
