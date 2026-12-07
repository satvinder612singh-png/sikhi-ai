/**
 * Structured, self-paced Sikhi learning pathways with verified references.
 * Progress works locally for guests (zero account required) and syncs with
 * `/api/workspace` (`learning_progress.completed_topics`) when signed in.
 */

export interface PathwayLesson {
  id: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  href: string;
  reference: string;
}

export interface LearningPathway {
  id: string;
  level: "Beginner" | "Intermediate" | "Scholarly";
  title: string;
  subtitle: string;
  lessons: PathwayLesson[];
}

export const GUEST_PROGRESS_STORAGE_KEY = "learnsikhi_guest_progress_v1";

export const LEARNING_PATHWAYS: LearningPathway[] = [
  {
    id: "pathway-foundations",
    level: "Beginner",
    title: "Pathway 1: Core Foundations of Sikhi",
    subtitle:
      "Start here if you are new to Sikhi or revisiting core principles from Guru Nanak Dev Ji to daily ethics.",
    lessons: [
      {
        id: "mool_mantar",
        title: "1. Ik Onkar & Mool Mantar",
        summary:
          "Word-by-word exploration of Sri Guru Granth Sahib Ji's opening stanza and the oneness of the Creator.",
        estimatedMinutes: 6,
        href: "/foundations",
        reference: "Sri Guru Granth Sahib Ji • Ang 1",
      },
      {
        id: "ten_gurus",
        title: "2. Lineage of the Ten Gurus",
        summary:
          "Chronological journey from Guru Nanak Dev Ji (1469) through Guru Gobind Singh Ji (1708).",
        estimatedMinutes: 10,
        href: "/foundations",
        reference: "Bhai Gurdas Ji Vaars • Sri Gur Sobha",
      },
      {
        id: "panj_kakaar",
        title: "3. Panj Kakaar & Khalsa Discipline",
        summary:
          "Origins of the 1699 Vaisakhi Khalsa Panth and ethical meaning of the Five Articles of Faith.",
        estimatedMinutes: 8,
        href: "/foundations",
        reference: "Rehatnama Literature • Mahan Kosh",
      },
      {
        id: "ardas_tradition",
        title: "4. Ardas, Langar & Everyday Seva",
        summary:
          "Shared community remembrance, equality in Sangat and Pangat, and selfless service.",
        estimatedMinutes: 5,
        href: "/foundations",
        reference: "Ang 967 (SGGS) • Bhai Gurdas Vaar 20 & Puratan Janamsakhi",
      },
    ],
  },
  {
    id: "pathway-gurbani-kirtan",
    level: "Intermediate",
    title: "Pathway 2: Sri Guru Granth Sahib Ji & 31 Raags",
    subtitle:
      "Learn how Gurbani poetry is structured, how to navigate Ang 1–1430, and how the 8 Pehars guide Kirtan.",
    lessons: [
      {
        id: "sggs_compilation",
        title: "1. Adi Granth (1604) & Damdami Bir Tradition",
        summary:
          "How Guru Arjan Dev Ji and Guru Gobind Singh Ji preserved authentic Shabad texts.",
        estimatedMinutes: 8,
        href: "/granths",
        reference: "Kartarpur Bir • Encyclopaedia of Sikhism",
      },
      {
        id: "sggs_ang_1_explorer",
        title: "2. Navigating Japji Sahib & Ang References",
        summary:
          "Practice jumping directly to Ang references inside the bilingual Granth reader.",
        estimatedMinutes: 7,
        href: "/granths?ang=1",
        reference: "Sri Guru Granth Sahib Ji • Ang 1–8",
      },
      {
        id: "kirtan_31_raags",
        title: "3. Understanding the 31 Raags & 8 Pehars",
        summary:
          "How classical Gurmat Sangeet organises moods across the 24-hour cycle.",
        estimatedMinutes: 9,
        href: "/granths?tab=kirtan",
        reference: "SGGS Raag Index • Puratan Tanti Saaj",
      },
    ],
  },
  {
    id: "pathway-history-sources",
    level: "Scholarly",
    title: "Pathway 3: Sikh Matriarchs, Granths & Historiography",
    subtitle:
      "Build historical literacy by separating primary manuscripts and scholarly editions from secondary summaries.",
    lessons: [
      {
        id: "matriarchs_seva",
        title: "1. Sikh Matriarchs & Kaur Leadership",
        summary:
          "Explore Mata Khivi Ji, Mata Sundari Ji, Mata Sahib Kaur Ji, and Mai Bhago Ji in historical records.",
        estimatedMinutes: 10,
        href: "/matriarchs",
        reference: "Ang 967 (SGGS) • Historical Hukamnamas",
      },
      {
        id: "sources_literacy",
        title: "2. Primary Sources vs. Later Chronicles",
        summary:
          "How historians cross-check Hukamnamas, Vaars, Janamsakhis, and Bhat Vahis.",
        estimatedMinutes: 9,
        href: "/sources",
        reference: "Learn Sikhi Verified Archive Catalogue",
      },
      {
        id: "ask_scholars_study",
        title: "3. Evidence-Based Inquiry in Practice",
        summary:
          "Compare peer-reviewed community answers and submit source-backed corrections.",
        estimatedMinutes: 6,
        href: "/qna",
        reference: "Sangat & Verified Scholars Q&A",
      },
    ],
  },
];

export function readGuestProgress(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_PROGRESS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(String).filter(Boolean);
  } catch {
    return [];
  }
}

export function writeGuestProgress(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_PROGRESS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors in private mode
  }
}
