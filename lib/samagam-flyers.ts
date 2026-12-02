"use client";

import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from "firebase/storage";
import { getFirebaseAuth, getFirebaseDb, getFirebaseStorage } from "@/lib/firebase/client";
import { compressUploadImage } from "@/lib/client-image-compress";
import type { SikhiNewsItem } from "@/app/api/sikhi-news/route";

export const FLYER_COUNTRIES = [
  "UK",
  "Canada",
  "India",
  "USA",
  "Australia",
  "Europe",
] as const;

export const FLYER_CATEGORIES = [
  "Kirtan Samagam",
  "Rainsabai",
  "Youth Camp",
  "Nagar Kirtan",
  "Katha",
  "Seva",
] as const;

export type FlyerCategory = (typeof FLYER_CATEGORIES)[number];

export const SUGGESTED_FLYER_TAGS = [
  "Akhand Kirtan",
  "Tanti Saaj",
  "Amrit Sanchar",
  "Youth",
  "Langar",
  "Gatka",
  "Livestream",
  "Family Friendly",
  "Gurpurab",
] as const;

export const MAX_FLYER_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_FLYER_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface SamagamFlyerRecord {
  id: string;
  title: string;
  venue: string;
  event_date: string;
  event_time: string;
  country: string;
  city: string;
  category: FlyerCategory | string;
  organizer_name: string;
  tags: string[];
  image_url: string;
  storage_path: string | null;
  created_by_uid: string;
  created_by_name: string;
  is_verified_organizer: boolean;
  notes: string;
  created_at: string;
  edited_at?: string | null;
  isCuratedSample?: boolean;
}

export function isOfficialAdminEmail(email?: string | null): boolean {
  const lower = (email || "").trim().toLowerCase();
  if (!lower) return false;
  const rawConfigured = (
    process.env.NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL || ""
  ).trim();
  const list = rawConfigured
    ? rawConfigured
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : ["satvinder612singh@gmail.com", "student1313@learnsikhi.com"];
  return list.includes(lower);
}

export function formatEventDateLabel(dateStr: string): string {
  const trimmed = (dateStr || "").trim();
  if (!trimmed) return "Upcoming";
  const parsed = new Date(`${trimmed}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function normalizeFlyerTimestamp(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === "string") return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function uploadSamagamFlyerImage(
  flyerId: string,
  _uid: string,
  file: File
): Promise<{ imageUrl: string; storagePath: string }> {
  if (!ALLOWED_FLYER_TYPES.has(file.type)) {
    throw new Error("Flyer image must be a JPG, PNG, or WebP file.");
  }
  if (file.size > MAX_FLYER_BYTES) {
    throw new Error("Flyer image must be 5 MB or smaller.");
  }

  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error("Sign in as an authorized organizer or editor to upload flyers.");
  }

  const preparedFile = await compressUploadImage(file, "flyer");
  const idToken = await currentUser.getIdToken();
  const fd = new FormData();
  fd.append("file", preparedFile);
  fd.append("folder", "flyers");
  fd.append("recordId", flyerId);

  const res = await fetch("/api/upload-image", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    body: fd,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    url?: string;
    publicUrl?: string;
    path?: string;
    error?: string;
  } | null;

  const imageUrl = data?.url || data?.publicUrl;
  if (!res.ok || !data?.ok || !imageUrl) {
    throw new Error(
      data?.error || `Flyer upload failed (HTTP ${res.status}).`
    );
  }

  return {
    imageUrl,
    storagePath: data.path || `site-media/flyers/${flyerId}`,
  };
}

export async function createSamagamFlyerDoc(params: {
  uid: string;
  creatorName: string;
  isVerifiedOrganizer: boolean;
  file: File;
  title: string;
  venue: string;
  eventDate: string;
  eventTime: string;
  country: string;
  city: string;
  category: FlyerCategory;
  organizerName: string;
  tags: string[];
  notes: string;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error("Firestore is not configured.");
  }

  const flyerId = `flyer_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const { imageUrl, storagePath } = await uploadSamagamFlyerImage(
    flyerId,
    params.uid,
    params.file
  );

  const cleanTags = params.tags
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);

  await setDoc(doc(db, "samagam_flyers", flyerId), {
    id: flyerId,
    title: params.title.trim().slice(0, 140),
    venue: params.venue.trim().slice(0, 160),
    event_date: params.eventDate.trim().slice(0, 40),
    event_time: params.eventTime.trim().slice(0, 60),
    country: params.country.trim().slice(0, 60),
    city: params.city.trim().slice(0, 80),
    category: params.category,
    organizer_name: params.organizerName.trim().slice(0, 120),
    tags: cleanTags,
    image_url: imageUrl,
    storage_path: storagePath,
    created_by_uid: params.uid,
    created_by_name: (params.creatorName || "Sangat Organizer").slice(0, 100),
    is_verified_organizer: Boolean(params.isVerifiedOrganizer),
    notes: params.notes.trim().slice(0, 800),
    created_at: serverTimestamp(),
  });

  return flyerId;
}

export async function deleteSamagamFlyerDoc(
  flyer: SamagamFlyerRecord
): Promise<void> {
  if (flyer.isCuratedSample) return;
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");

  await deleteDoc(doc(db, "samagam_flyers", flyer.id));

  if (flyer.storage_path) {
    const storage = getFirebaseStorage();
    if (storage) {
      try {
        await deleteObject(ref(storage, flyer.storage_path));
      } catch {
        // Ignore if already removed or missing
      }
    }
  }
}

export async function toggleFlyerVerifiedDoc(
  flyerId: string,
  verified: boolean
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");
  await updateDoc(doc(db, "samagam_flyers", flyerId), {
    is_verified_organizer: Boolean(verified),
  });
}

export async function uploadSamagamReplacementImage(
  file: File
): Promise<string> {
  if (!ALLOWED_FLYER_TYPES.has(file.type)) {
    throw new Error("Flyer image must be a JPG, PNG, or WebP file.");
  }
  if (file.size > MAX_FLYER_BYTES) {
    throw new Error("Flyer image must be 5 MB or smaller.");
  }
  const auth = getFirebaseAuth();
  const fbUser = auth?.currentUser;
  if (!fbUser) {
    throw new Error("Please sign in to upload a flyer poster.");
  }
  const idToken = await fbUser.getIdToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", "flyers");
  formData.append("recordId", `flyer-edit-${Date.now()}`);

  const res = await fetch("/api/upload-image", {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}` },
    body: formData,
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    url?: string;
    error?: string;
  } | null;
  if (!res.ok || !data?.ok || !data.url) {
    throw new Error(data?.error || "Could not upload poster image.");
  }
  return data.url;
}

export async function updateSamagamFlyerDoc(
  flyerId: string,
  patch: {
    title: string;
    venue: string;
    event_date: string;
    event_time: string;
    country: string;
    city: string;
    category: FlyerCategory;
    organizer_name: string;
    tags: string[];
    notes: string;
    image_url?: string;
    is_verified_organizer?: boolean;
  }
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");

  const cleanTags = patch.tags
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);

  const payload: Record<string, unknown> = {
    title: patch.title.trim().slice(0, 140),
    venue: patch.venue.trim().slice(0, 160),
    event_date: patch.event_date.trim().slice(0, 40),
    event_time: (patch.event_time.trim() || "Evening Program").slice(0, 60),
    country: patch.country.trim().slice(0, 60),
    city: patch.city.trim().slice(0, 80),
    category: patch.category,
    organizer_name: patch.organizer_name.trim().slice(0, 120),
    tags: cleanTags,
    notes: patch.notes.trim().slice(0, 800),
    edited_at: serverTimestamp(),
  };

  if (typeof patch.image_url === "string" && patch.image_url.trim()) {
    payload.image_url = patch.image_url.trim().slice(0, 1000);
  }
  if (typeof patch.is_verified_organizer === "boolean") {
    payload.is_verified_organizer = patch.is_verified_organizer;
  }

  await updateDoc(doc(db, "samagam_flyers", flyerId), payload);
}

function escapeIcsText(raw: string): string {
  return (raw || "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsDateTime(dateStr: string, timeStr: string): { start: string; end: string } {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())
    ? dateStr.trim()
    : new Date().toISOString().slice(0, 10);

  let hours = 18;
  let minutes = 0;
  const match24 = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (match24) {
    hours = Math.min(23, Math.max(0, parseInt(match24[1], 10)));
    minutes = Math.min(59, Math.max(0, parseInt(match24[2], 10)));
    if (/pm/i.test(timeStr) && hours < 12) hours += 12;
    if (/am/i.test(timeStr) && hours === 12) hours = 0;
  }

  const startDt = new Date(
    `${cleanDate}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`
  );
  const endDt = new Date(startDt.getTime() + 2 * 60 * 60 * 1000);

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
      d.getDate()
    ).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}${String(
      d.getMinutes()
    ).padStart(2, "0")}00`;

  return { start: fmt(startDt), end: fmt(endDt) };
}

export function downloadSamagamIcs(flyer: SamagamFlyerRecord): void {
  const { start, end } = toIcsDateTime(flyer.event_date, flyer.event_time);
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const location = `${flyer.venue}, ${flyer.city}, ${flyer.country}`;
  const description = [
    `Category: ${flyer.category}`,
    `Organizer: ${flyer.organizer_name}`,
    `Time: ${flyer.event_time}`,
    flyer.notes ? `Details: ${flyer.notes}` : "",
    flyer.tags.length > 0 ? `Tags: ${flyer.tags.join(", ")}` : "",
    "Shared via LearnSikhi Global Samagam & Programs Board",
  ]
    .filter(Boolean)
    .join("\\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LearnSikhi//Global Samagam Board//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${flyer.id}@learnsikhi.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(flyer.title)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  const blob = new Blob([lines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const slug = flyer.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  anchor.href = url;
  anchor.download = `${slug || "samagam-program"}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const STARTER_SAMAGAM_FLYERS: SamagamFlyerRecord[] = [
  {
    id: "sample-uk-southall-rainsabai",
    title: "Annual UK International Rainsabai Kirtan Samagam",
    venue: "Sri Guru Singh Sabha Gurdwara, Havelock Road",
    event_date: "2026-12-12",
    event_time: "6:00 PM – 5:00 AM GMT",
    country: "UK",
    city: "Southall, London",
    category: "Rainsabai",
    organizer_name: "UK Sangat Akhand Kirtan Jatha",
    tags: ["Akhand Kirtan", "Rainsabai", "Amrit Sanchar", "Livestream", "Langar"],
    image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20Golden%20Temple%20(Harmandir%20Sahib)%20in%20Amritsar,%20with%20devotees%20visiting%20the%20shrine,%20ca.1890%E2%80%931900.png?width=1200",
    storage_path: null,
    created_by_uid: "official-learnsikhi",
    created_by_name: "LearnSikhi Official",
    is_verified_organizer: true,
    notes:
      "All-night Keertan Darbar with visiting Jathas from Birmingham, Coventry, and Amritsar. Guru Ka Langar served continuously.",
    created_at: "2026-11-29T18:00:00.000Z",
    isCuratedSample: true,
  },
  {
    id: "sample-canada-brampton-youth-camp",
    title: "Ontario Khalsa Youth Sikhi & Gurmat Leadership Camp",
    venue: "Gurdwara Nanaksar & Peel Community Sanctuary",
    event_date: "2026-12-19",
    event_time: "9:00 AM – 4:30 PM EST",
    country: "Canada",
    city: "Brampton, Ontario",
    category: "Youth Camp",
    organizer_name: "Sangat Youth Heritage Ontario",
    tags: ["Youth", "Tanti Saaj", "Gatka", "Family Friendly", "Langar"],
    image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20establishment%20of%20the%20Khalsa%20by%20Guru%20Gobind%20Singh%20at%20Anandpur%20Sahib%20on%20Vaisakhi%20in%201699.jpg?width=1200",
    storage_path: null,
    created_by_uid: "official-learnsikhi",
    created_by_name: "LearnSikhi Official",
    is_verified_organizer: true,
    notes:
      "Interactive Santhiya workshops, Tanti Saaj intro sessions, Gatka heritage demonstrations, and youth Q&A with scholars.",
    created_at: "2026-11-28T16:00:00.000Z",
    isCuratedSample: true,
  },
  {
    id: "sample-india-anandpur-kirtan",
    title: "Puratan Tanti Saaj & Classical Raag Kirtan Darbar",
    venue: "Takht Sri Kesgarh Sahib Precinct",
    event_date: "2026-12-26",
    event_time: "4:30 AM – 11:00 PM IST",
    country: "India",
    city: "Sri Anandpur Sahib, Punjab",
    category: "Kirtan Samagam",
    organizer_name: "Gurmat Sangeet Revival Sabha",
    tags: ["Tanti Saaj", "Gurpurab", "Livestream", "Family Friendly"],
    image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Nanak%20listening%20to%20musicians,%20circa%201680.jpg?width=1200",
    storage_path: null,
    created_by_uid: "official-learnsikhi",
    created_by_name: "LearnSikhi Official",
    is_verified_organizer: true,
    notes:
      "Classical Partaal and Pehar Raag renditions featuring Rabab, Saranda, Taus, and Dilruba in tribute to the Chaar Sahibzaade.",
    created_at: "2026-11-27T14:00:00.000Z",
    isCuratedSample: true,
  },
  {
    id: "sample-usa-yuba-nagar-kirtan",
    title: "West Coast Grand Nagar Kirtan & Heritage Procession",
    venue: "Gurdwara Tierra Buena Road",
    event_date: "2027-01-03",
    event_time: "8:00 AM – 3:00 PM PST",
    country: "USA",
    city: "Yuba City, California",
    category: "Nagar Kirtan",
    organizer_name: "California Sikh Council",
    tags: ["Gurpurab", "Gatka", "Langar", "Family Friendly"],
    image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Gobind%20Singh%20on%20horseback,%20hunting,%20and%20accompanied%20by%20attendants,%20Punjab%20Hills,%20Guler,%20circa%201760%E2%80%9370.jpg?width=1200",
    storage_path: null,
    created_by_uid: "official-learnsikhi",
    created_by_name: "LearnSikhi Official",
    is_verified_organizer: true,
    notes:
      "Commemorating Sri Guru Gobind Singh Ji Parkash Purab with Panj Pyare procession, Shabad Kirtan floats, and community langar.",
    created_at: "2026-11-26T12:00:00.000Z",
    isCuratedSample: true,
  },
  {
    id: "sample-australia-melbourne-katha",
    title: "Japji Sahib & Puratan Itihaas Evening Katha Series",
    venue: "Craigieburn Gurdwara Sahib",
    event_date: "2026-12-14",
    event_time: "6:30 PM – 8:30 PM AEDT",
    country: "Australia",
    city: "Melbourne, Victoria",
    category: "Katha",
    organizer_name: "Melbourne Gurmat Vichaar Circle",
    tags: ["Youth", "Family Friendly", "Livestream"],
    image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib,_Amritsar_02.jpg?width=1200",
    storage_path: null,
    created_by_uid: "official-learnsikhi",
    created_by_name: "LearnSikhi Official",
    is_verified_organizer: true,
    notes:
      "Bilingual Punjabi and English exposition on Japji Sahib Pauris 1–16 and practical daily application for students and families.",
    created_at: "2026-11-25T10:00:00.000Z",
    isCuratedSample: true,
  },
  {
    id: "sample-europe-frankfurt-seva",
    title: "European Sangat Winter Langar & Warm Clothing Seva Drive",
    venue: "Gurdwara Sikh Center Frankfurt",
    event_date: "2026-12-06",
    event_time: "10:00 AM – 4:00 PM CET",
    country: "Europe",
    city: "Frankfurt, Germany",
    category: "Seva",
    organizer_name: "EuroSikh Seva Network",
    tags: ["Langar", "Youth", "Family Friendly"],
    image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru%20Arjan%20painting.jpg?width=1200",
    storage_path: null,
    created_by_uid: "official-learnsikhi",
    created_by_name: "LearnSikhi Official",
    is_verified_organizer: true,
    notes:
      "Community winter langar preparation and warm winter coat assembly for local shelters across the Rhine-Main region.",
    created_at: "2026-11-24T09:00:00.000Z",
    isCuratedSample: true,
  },
];

export const CURATED_SIKHI_NEWS_ITEMS: SikhiNewsItem[] = [
  {
    id: "curated-news-1",
    title: "Global Sangat Prepares Commemorative Programs for Shaheedi Week (Poh)",
    category: "Global Sangat",
    sourceName: "LearnSikhi Global Desk",
    source: "LearnSikhi Global Desk",
    publishedAt: "Nov 2026",
    summary:
      "Gurdwaras across the UK, Canada, India, USA, and Australia are organizing youth-led Itihaas evenings, Sehaj Paath bhogs, and Tanti Saaj samagams.",
    keyPoints: [
      "Community hubs are emphasizing multilingual English-Punjabi katha for younger generations.",
      "Interactive local flyers can now be shared directly via the Global Samagam Flyer Board above.",
      "Warm community langar and charitable drives accompany commemorative prayers.",
    ],
    whyItMatters:
      "Shared remembrance unites diaspora and Punjab communities around fearless compassion and truth.",
    highlightQuote: "ਨਿਰਭਉ ਨਿਰਵੈਰੁ — Fearless and free of animosity in every season.",
    sourceUrl: "/foundations",
    url: "/foundations",
    imageUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20Golden%20Temple%20(Harmandir%20Sahib)%20in%20Amritsar,%20with%20devotees%20visiting%20the%20shrine,%20ca.1890%E2%80%931900.png?width=1200",
    pinned: true,
  },
  {
    id: "curated-news-2",
    title: "Revival of Traditional Tanti Saaj & Partaal Raag Kirtan Among Youth",
    category: "Kirtan & Culture",
    sourceName: "Gurmat Sangeet Commons",
    source: "Gurmat Sangeet Commons",
    publishedAt: "Nov 2026",
    summary:
      "A growing wave of academies in Punjab, London, Toronto, and California are training young students on the Rabab, Dilruba, Taus, and Saranda.",
    keyPoints: [
      "Original 31 Raag & Ghar notation is seeing renewed study at weekend Gurdwara academies.",
      "Students are pairing Puratan compositions with acoustic string accompaniment.",
      "Listen to curated Pehar-aligned streams inside our Granths & Kirtan sanctuary.",
    ],
    whyItMatters:
      "Preserving the Guru Sahibs' musical grammar safeguards the emotional depth of Shabad Kirtan.",
    sourceUrl: "/granths",
    url: "/granths",
    imageUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Miniature%20painting%20of%20Guru%20Nanak%20listening%20to%20musicians,%20circa%201680.jpg?width=1200",
  },
  {
    id: "curated-news-3",
    title: "Digital Preservation of Puratan Gurmukhi Manuscripts & Santhiya Notes",
    category: "Punjab & Heritage",
    sourceName: "Itihaas Digitization Network",
    source: "Itihaas Digitization Network",
    publishedAt: "Nov 2026",
    summary:
      "Researchers and archivists continue cataloging rare lithographs, Bhai Vir Singh commentaries, and historical Hukamnamas for open public study.",
    keyPoints: [
      "Open-access transcriptions help students compare Larivaar and Pad Chhed readings cleanly.",
      "Verified historical citations guard against modern misinterpretations.",
      "Browse primary canonical works and Vaaran in our Sources & Articles library.",
    ],
    whyItMatters:
      "Accessible primary manuscripts empower every learner to verify Sikh history at the source.",
    sourceUrl: "/sources",
    url: "/sources",
    imageUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib,_Amritsar_02.jpg?width=1200",
  },
  {
    id: "curated-news-4",
    title: "Cross-Campus Seva & Winter Langar Drives Expand Across University Sikh Societies",
    category: "Seva & Community",
    sourceName: "Campus Sangat Dispatch",
    source: "Campus Sangat Dispatch",
    publishedAt: "Nov 2026",
    summary:
      "University Sikh societies across North America, Europe, and Australasia are hosting weekly hot-meal distributions and warm-kit drives.",
    keyPoints: [
      "Inspired by Mata Khivi Ji's inclusive Langar tradition and Guru Nanak's Vand Chhako.",
      "Students collaborate across local Gurdwaras and civic shelters.",
    ],
    whyItMatters:
      "Turns Gurmat philosophy into immediate, humble care within neighborhoods worldwide.",
    sourceUrl: "/matriarchs",
    url: "/matriarchs",
    imageUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru%20Arjan%20painting.jpg?width=1200",
  },
  {
    id: "curated-news-5",
    title: "Bilingual Gurmat Academies Adopt Interactive Scenarios & Gamified Santhiya",
    category: "Youth & Education",
    sourceName: "LearnSikhi Education Desk",
    source: "LearnSikhi Education Desk",
    publishedAt: "Nov 2026",
    summary:
      "Educators are blending traditional Sakhi storytelling with interactive decision scenarios, Raag time-cycle matching, and daily vocabulary sprints.",
    keyPoints: [
      "Self-paced tiers adjust seamlessly from young beginners to advanced researchers.",
      "Try today's Daily Chardi Kala Sprint inside Sikhi Games.",
    ],
    whyItMatters:
      "Keeps Sikh learning joyful, intellectually rigorous, and grounded in real-life ethics.",
    sourceUrl: "/games",
    url: "/games",
    imageUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20establishment%20of%20the%20Khalsa%20by%20Guru%20Gobind%20Singh%20at%20Anandpur%20Sahib%20on%20Vaisakhi%20in%201699.jpg?width=1200",
  },
];

export interface SikhiTimelineHighlight {
  year: string;
  era: string;
  title: string;
  gurmukhi: string;
  location: string;
  summary: string;
  href: string;
  ctaLabel: string;
}

export const SIKH_TIMELINE_HIGHLIGHTS: SikhiTimelineHighlight[] = [
  {
    year: "1469",
    era: "Parkash & Udasis",
    title: "Birth of Guru Nanak Dev Ji & Revelation of Oneness",
    gurmukhi: "ੴ ਸਤਿ ਨਾਮੁ",
    location: "Nankana Sahib & Sultanpur Lodhi",
    summary:
      "Guru Nanak Dev Ji proclaimed 'Na Ko Hindu, Na Ko Musalman' and traveled across Asia with Bhai Mardana Ji sharing Kirtan, Kirat, and Vand Chhako.",
    href: "/foundations",
    ctaLabel: "Explore 10 Gurus",
  },
  {
    year: "1604",
    era: "Eternal Word",
    title: "First Parkash of Adi Granth at Sri Harmandir Sahib",
    gurmukhi: "ਪੋਥੀ ਪਰਮੇਸਰ ਕਾ ਥਾਨੁ ॥",
    location: "Amritsar Sahib",
    summary:
      "Guru Arjan Dev Ji compiled the hymns of the Gurus alongside Bhagats and Bhatts with Bhai Gurdas Ji as scribe, installing Baba Buddha Ji as first Granthi.",
    href: "/granths",
    ctaLabel: "Read Granths & Kirtan",
  },
  {
    year: "1606",
    era: "Miri & Piri",
    title: "Guru Hargobind Sahib Ji Establishes Akal Takht Sahib",
    gurmukhi: "ਮੀਰੀ ਪੀਰੀ ਦੇ ਮਾਲਕ",
    location: "Sri Akal Takht Sahib, Amritsar",
    summary:
      "Following Guru Arjan Dev Ji's martyrdom, the Sixth Master donned the twin swords of temporal sovereignty (Miri) and spiritual light (Piri).",
    href: "/foundations",
    ctaLabel: "View Foundations",
  },
  {
    year: "1675",
    era: "Freedom of Conscience",
    title: "Martyrdom of Guru Tegh Bahadur Ji ('Hind Di Chadar')",
    gurmukhi: "ਤਿਲਕ ਜੰਞੂ ਰਾਖਾ ਪ੍ਰਭ ਤਾ ਕਾ ॥",
    location: "Chandni Chowk, Delhi",
    summary:
      "Ninth Master Guru Tegh Bahadur Ji willingly gave His head alongside Bhai Mati Das, Bhai Sati Das, and Bhai Dayala Ji to defend religious liberty for all.",
    href: "/foundations",
    ctaLabel: "Honor Shaheeds",
  },
  {
    year: "1699",
    era: "Sovereign Panth",
    title: "Vaisakhi Revelation of the Khalsa & Panj Pyare",
    gurmukhi: "ਵਾਹੁ ਵਾਹੁ ਗੋਬਿੰਦ ਸਿੰਘ ਆਪੇ ਗੁਰ ਚੇਲਾ ॥",
    location: "Takht Sri Kesgarh Sahib, Anandpur",
    summary:
      "Guru Gobind Singh Ji initiated the Panj Pyare with Khande Di Pahul, dissolving caste hierarchies and gifting the 5 Ks of disciplined courage.",
    href: "/foundations",
    ctaLabel: "Study the 5 Ks & Panj Pyare",
  },
  {
    year: "1708",
    era: "Shabad Guru",
    title: "Eternal Gurgaddi Bestowed Upon Sri Guru Granth Sahib Ji",
    gurmukhi: "ਸਭ ਸਿਖਨ ਕਉ ਹੁਕਮ ਹੈ ਗੁਰੂ ਮਾਨਿਓ ਗ੍ਰੰਥ ॥",
    location: "Takht Sri Hazur Sahib, Nanded",
    summary:
      "Guru Gobind Singh Ji vested perpetual spiritual Guruship in Sri Guru Granth Sahib Ji and temporal stewardship in the Khalsa Panth.",
    href: "/granths",
    ctaLabel: "Explore Sri Guru Granth Sahib Ji",
  },
  {
    year: "1799",
    era: "Misls & Sarkar-i-Khalsa",
    title: "Unification of Punjab & Matriarchal Diplomacy",
    gurmukhi: "ਦੇਗ ਤੇਗ ਫ਼ਤਹਿ",
    location: "Lahore & Majha Heartland",
    summary:
      "Guided by Misldars and visionary leaders like Mai Sada Kaur Ji, the sovereign confederacies unified Punjab into an era of pluralism and cultural flourishing.",
    href: "/matriarchs",
    ctaLabel: "Read Sikh Women Archive",
  },
];
