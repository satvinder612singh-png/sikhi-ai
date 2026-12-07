/**
 * Verified, cited Sikh historical timeline events connecting periods, places,
 * personalities, manuscripts/texts, and historiographical notes.
 * Grounded in primary sources and recognised academic scholarship.
 */

export type HistoricalPeriodId =
  | "all"
  | "guru_period"
  | "misl_era"
  | "sikh_empire"
  | "reform_era"
  | "modern_panth";

export const HISTORICAL_PERIODS: {
  id: HistoricalPeriodId;
  label: string;
  span: string;
}[] = [
  { id: "all", label: "All Eras", span: "1469–Present" },
  { id: "guru_period", label: "Guru Period", span: "1469–1708 CE" },
  { id: "misl_era", label: "Post-Guru & Misls", span: "1708–1799 CE" },
  { id: "sikh_empire", label: "Khalsa Raj", span: "1799–1849 CE" },
  { id: "reform_era", label: "Singh Sabha & Struggle", span: "1849–1947 CE" },
  { id: "modern_panth", label: "Contemporary Era", span: "1947–Present" },
];

export interface HistoricalReference {
  kind: "primary" | "secondary";
  citation: string;
}

export interface ConnectedManuscript {
  title: string;
  href: string;
}

export interface HistoricalEventRecord {
  id: string;
  yearSort: number;
  dateLabel: string;
  period: Exclude<HistoricalPeriodId, "all">;
  title: string;
  summary: string;
  place: string;
  region: string;
  personalities: string[];
  connectedManuscripts: ConnectedManuscript[];
  references: HistoricalReference[];
  disputedNote?: string;
}

export const SIKH_HISTORY_TIMELINE: HistoricalEventRecord[] = [
  {
    id: "hist-1469-prakash",
    yearSort: 1469,
    dateLabel: "1469 CE (1526 BK)",
    period: "guru_period",
    title: "Prakash of Sri Guru Nanak Dev Ji",
    summary:
      "Born at Rai Bhoi Ki Talwandi (Nankana Sahib) to Mata Tripta Ji and Mehta Kalu Ji; founder of the Sikh faith proclaiming Ik Onkar, equality, and truthful living.",
    place: "Nankana Sahib (Talwandi)",
    region: "Western Punjab",
    personalities: ["Guru Nanak Dev Ji", "Mata Tripta Ji"],
    connectedManuscripts: [
      { title: "Janamsakhi Literature & Foundations", href: "/foundations" },
      { title: "Japji Sahib (SGGS Ang 1)", href: "/granths?ang=1" },
    ],
    references: [
      { kind: "primary", citation: "Bhai Gurdas Ji, Vaar 1 (Pauris 23–44)" },
      {
        kind: "secondary",
        citation: "W. H. McLeod, Early Sikh Tradition (Oxford, 1980); Harbans Singh (ed.), Encyclopaedia of Sikhism",
      },
    ],
    disputedNote:
      "Earlier Puratan Janamsakhis and Bhai Bala traditions preserve differing birth months (Vaisakh vs. Katak Puranmashi), reflecting devotional commemoration alongside archival chronicles.",
  },
  {
    id: "hist-1521-kartarpur",
    yearSort: 1521,
    dateLabel: "c. 1521–1539 CE",
    period: "guru_period",
    title: "Kartarpur Community: Naam, Kirat & Pangat",
    summary:
      "Following his four great journeys (Udasis), Guru Nanak Dev Ji settled at Kartarpur on the River Ravi, institutionalising shared labour, daily kirtan, and Guru Ka Langar.",
    place: "Kartarpur Sahib (Ravi)",
    region: "Punjab",
    personalities: ["Guru Nanak Dev Ji", "Guru Angad Dev Ji (Bhai Lehna)"],
    connectedManuscripts: [
      { title: " Kartarpur Heritage & Foundations", href: "/foundations" },
      { title: "Sri Guru Granth Sahib Ji", href: "/granths" },
    ],
    references: [
      { kind: "primary", citation: "Bhai Gurdas Ji, Vaar 1 (Pauri 38)" },
      {
        kind: "secondary",
        citation: "J. S. Grewal, Guru Nanak in History (Panjab University, 1969)",
      },
    ],
  },
  {
    id: "hist-1539-gurumukhi-langar",
    yearSort: 1539,
    dateLabel: "1539–1552 CE",
    period: "guru_period",
    title: "Systematisation of Gurmukhi & Expansion of Langar",
    summary:
      "Guru Angad Dev Ji standardised the Gurmukhi script at Khadur Sahib for teaching Gurbani, while Mata Khivi Ji administered Guru Ka Langar celebrated directly in Gurbani.",
    place: "Khadur Sahib",
    region: "Majha (Punjab)",
    personalities: ["Guru Angad Dev Ji", "Mata Khivi Ji"],
    connectedManuscripts: [
      { title: "SGGS Ang 967 (Balwand & Satta)", href: "/granths?ang=967" },
      { title: "Gurmukhi Learning Academy", href: "/gurmukhi" },
      { title: "Sikh Matriarchs Profile", href: "/matriarchs" },
    ],
    references: [
      { kind: "primary", citation: "Sri Guru Granth Sahib Ji, Ang 967 (Ramkali Ki Vaar)" },
      {
        kind: "secondary",
        citation: "Harbans Singh (ed.), The Encyclopaedia of Sikhism (Punjabi University)",
      },
    ],
  },
  {
    id: "hist-1604-adi-granth",
    yearSort: 1604,
    dateLabel: "1604 CE (Bhadon 1661 BK)",
    period: "guru_period",
    title: "Compilation & Installation of the Adi Granth (Kartarpur Bir)",
    summary:
      "Guru Arjan Dev Ji compiled hymns of the Sikh Gurus and Bhagats into a structured Raag taxonomy scribed by Bhai Gurdas Ji, installed at Sri Harmandir Sahib with Baba Buddha Ji as first Granthi.",
    place: "Amritsar (Sri Harmandir Sahib)",
    region: "Majha (Punjab)",
    personalities: ["Guru Arjan Dev Ji", "Bhai Gurdas Ji", "Baba Buddha Ji"],
    connectedManuscripts: [
      { title: "Kartarpur Pothi Exhibition", href: "/exhibitions" },
      { title: "31 Raags & Granths Library", href: "/granths" },
    ],
    references: [
      { kind: "primary", citation: "Kartarpur Pothi Colophon (Samvat 1661 / 1604 CE)" },
      {
        kind: "secondary",
        citation: "Pashaura Singh, The Guru Granth Sahib: Canon, Meaning and Authority (Oxford, 2000)",
      },
    ],
  },
  {
    id: "hist-1606-akal-takht",
    yearSort: 1606,
    dateLabel: "1606–1609 CE",
    period: "guru_period",
    title: "Miri-Piri & Construction of Sri Akal Takht Sahib",
    summary:
      "Following Guru Arjan Dev Ji's martyrdom (1606 CE), Guru Hargobind Sahib Ji donned two swords symbolising spiritual (Piri) and temporal sovereignty (Miri), raising Sri Akal Takht Sahib opposite Harmandir Sahib.",
    place: "Amritsar (Sri Akal Takht Sahib)",
    region: "Majha (Punjab)",
    personalities: ["Guru Hargobind Sahib Ji", "Guru Arjan Dev Ji", "Baba Buddha Ji"],
    connectedManuscripts: [
      { title: "Akal Takht Architecture Exhibit", href: "/exhibitions" },
      { title: "Verified Sources Catalogue", href: "/sources" },
    ],
    references: [
      { kind: "primary", citation: "Dabistan-i-Mazahib (c. 1645); Bhai Gurdas Ji Vaar 26" },
      {
        kind: "secondary",
        citation: "J. S. Grewal, The Sikhs of the Punjab (Cambridge University Press)",
      },
    ],
    disputedNote:
      "Traditional Sikh dates place Akal Takht completion around 1606 CE and formal inauguration in 1609 CE; modern historians debate the exact sequence across 1606–1609.",
  },
  {
    id: "hist-1675-martyrdom",
    yearSort: 1675,
    dateLabel: "1675 CE (Nov 1675)",
    period: "guru_period",
    title: "Martyrdom of Guru Tegh Bahadur Ji in Delhi",
    summary:
      "Guru Tegh Bahadur Ji, Bhai Mati Das Ji, Bhai Sati Das Ji, and Bhai Dayala Ji laid down their lives in Chandni Chowk defending freedom of conscience and Kashmiri Pandits.",
    place: "Delhi (Sis Ganj)",
    region: "North India",
    personalities: ["Guru Tegh Bahadur Ji", "Bhai Mati Das Ji", "Bhai Sati Das Ji", "Bhai Dayala Ji"],
    connectedManuscripts: [
      { title: "Salok Mahalla 9 (SGGS Ang 1426)", href: "/granths?ang=1426" },
      { title: "Bachitra Natak Accounts", href: "/sources" },
    ],
    references: [
      { kind: "primary", citation: "Sri Guru Granth Sahib Ji, Salok Mahalla 9; Bhat Vahis" },
      {
        kind: "secondary",
        citation: "Ganda Singh, Guru Tegh Bahadur (Patiala); J. S. Grewal (CUP)",
      },
    ],
  },
  {
    id: "hist-1699-khalsa",
    yearSort: 1699,
    dateLabel: "1699 CE (Vaisakhi)",
    period: "guru_period",
    title: "Creation of the Khalsa Panth & Panj Pyare",
    summary:
      "At Anandpur Sahib, Guru Gobind Singh Ji initiated the Five Beloved Ones (Panj Pyare) with Khande Di Pahul, alongside Mata Sahib Kaur Ji's gift of Patase, forging a casteless sovereign fraternity.",
    place: "Anandpur Sahib",
    region: "Shivalik Foothills (Punjab)",
    personalities: ["Guru Gobind Singh Ji", "Mata Sahib Kaur Ji", "Bhai Daya Singh Ji"],
    connectedManuscripts: [
      { title: "Sri Gur Sobha & Khalsa Painting", href: "/exhibitions" },
      { title: "Five Ks & Rehat Studies", href: "/foundations" },
    ],
    references: [
      { kind: "primary", citation: "Kavi Sainapati, Sri Gur Sobha (c. 1711 CE); Hukamnamas" },
      {
        kind: "secondary",
        citation: "Ganda Singh (ed.), Sri Gur Sobha; Nikky-Guninder Kaur Singh, The Birth of the Khalsa",
      },
    ],
    disputedNote:
      "Early chroniclers (Sainapati, Koer Singh) vary slightly on compositional dates (Sri Gur Sobha is dated c. 1711 CE by Ganda Singh vs. 1741 in later manuscript colophons).",
  },
  {
    id: "hist-1705-muktsar",
    yearSort: 1705,
    dateLabel: "1705 CE",
    period: "guru_period",
    title: "Mai Bhago & the Chali Mukte at Khidrane Di Dhab",
    summary:
      "Mata Bhag Kaur (Mai Bhago) rallied forty Sikhs back to stand against Mughal pursuit at Khidrane Di Dhab (Muktsar), where Guru Gobind Singh Ji blessed them as the Forty Liberated Ones.",
    place: "Muktsar Sahib",
    region: "Malwa (Punjab)",
    personalities: ["Mai Bhago Ji", "Guru Gobind Singh Ji", "Bhai Mahan Singh Ji"],
    connectedManuscripts: [
      { title: "Sikh Matriarchs Exhibition", href: "/matriarchs" },
      { title: "Foundations — Today in Sikhi", href: "/foundations" },
    ],
    references: [
      { kind: "primary", citation: "Ardas Panthic Remembrance; Bhat Vahis" },
      {
        kind: "secondary",
        citation: "Encyclopaedia of Sikhism; Doris Jakobsh, Relocating Gender in Sikh History",
      },
    ],
  },
  {
    id: "hist-1708-granth-guruship",
    yearSort: 1708,
    dateLabel: "1708 CE (Nanded)",
    period: "guru_period",
    title: "Eternal Guruship Conferred upon Sri Guru Granth Sahib Ji",
    summary:
      "At Nanded (Hazur Sahib), Guru Gobind Singh Ji vested perpetual spiritual authority in Sri Guru Granth Sahib Ji (the Damdami Bir including Guru Tegh Bahadur Ji's Bani).",
    place: "Nanded (Takht Sri Hazur Sahib)",
    region: "Deccan (Maharashtra)",
    personalities: ["Guru Gobind Singh Ji", "Bhai Mani Singh Ji"],
    connectedManuscripts: [
      { title: "Sri Guru Granth Sahib Ji Explorer", href: "/granths" },
      { title: "Primary Sources Concordance", href: "/sources" },
    ],
    references: [
      { kind: "primary", citation: "Kavi Sainapati, Sri Gur Sobha (Ch. 18); Bhat Vahi Talauda" },
      {
        kind: "secondary",
        citation: "Harbans Singh, Heritage of the Sikhs; Gurinder Singh Mann, The Making of Sikh Scripture",
      },
    ],
  },
  {
    id: "hist-1710-sirhind",
    yearSort: 1710,
    dateLabel: "1710–1716 CE",
    period: "misl_era",
    title: "Baba Banda Singh Bahadur & First Khalsa Sovereign Administration",
    summary:
      "Acting on Guru Gobind Singh Ji's mandate, Banda Singh Bahadur abolished Zamindari landlordism in favour of tillers and struck Nanak-Gobind sovereign coins before his martyrdom in 1716.",
    place: "Lohgarh & Sirhind",
    region: "Eastern Punjab",
    personalities: ["Baba Banda Singh Bahadur"],
    connectedManuscripts: [
      { title: "Historical Chronicles Archive", href: "/sources" },
    ],
    references: [
      { kind: "primary", citation: "Khafi Khan, Muntakhab-ul-Lubab; Contemporary Sikh Coinage" },
      {
        kind: "secondary",
        citation: "Ganda Singh, Life of Banda Singh Bahadur (Khalsa College, 1935)",
      },
    ],
  },
  {
    id: "hist-1737-bhai-mani-singh",
    yearSort: 1737,
    dateLabel: "1737 / 1738 CE",
    period: "misl_era",
    title: "Martyrdom of Bhai Mani Singh Ji",
    summary:
      "Head Granthi of Sri Harmandir Sahib and preeminent scribe-scholar who compiled Janamsakhi-era Banis and oversaw the Amritsar congregation before his martyrdom at Nakhas Chowk, Lahore.",
    place: "Lahore (Nakhas Chowk)",
    region: "Punjab",
    personalities: ["Bhai Mani Singh Ji"],
    connectedManuscripts: [
      { title: "Shaheeds & Sikh Scribes", href: "/foundations" },
    ],
    references: [
      { kind: "primary", citation: "Ratan Singh Bhangu, Sri Gur Panth Prakash; Bhat Vahis" },
      {
        kind: "secondary",
        citation: "Encyclopaedia of Sikhism; Bhai Kahn Singh Nabha, Mahan Kosh",
      },
    ],
    disputedNote:
      "Historical sources differ between June 1737 CE (Ratan Singh Bhangu / Ganda Singh) and 1738 CE (Kesar Singh Chhibbar / Macauliffe).",
  },
  {
    id: "hist-1799-lahore-sarkar",
    yearSort: 1799,
    dateLabel: "1799–1839 CE",
    period: "sikh_empire",
    title: "Maharaja Ranjit Singh Unites the Misls (Sarkar-i-Khalsa)",
    summary:
      "Assuming control of Lahore in 1799 and consolidating the twelve Sikh Misls, Maharaja Ranjit Singh established a multifaith Punjabi kingdom renowned for Patronage of Harmandir Sahib's gold embellishment and illustrated manuscripts.",
    place: "Lahore & Amritsar",
    region: "Sikh Empire",
    personalities: ["Maharaja Ranjit Singh", "Mai Sada Kaur Ji"],
    connectedManuscripts: [
      { title: "Darbar-era Paintings & Architecture", href: "/exhibitions" },
    ],
    references: [
      { kind: "primary", citation: "Sohan Lal Suri, Umdat-ut-Tawarikh (Lahore Court Chronicle)" },
      {
        kind: "secondary",
        citation: "Khushwant Singh, A History of the Sikhs Vol. 1; J. S. Grewal",
      },
    ],
  },
  {
    id: "hist-1873-singh-sabha",
    yearSort: 1873,
    dateLabel: "1873–1930 CE",
    period: "reform_era",
    title: "Singh Sabha Movement & Bhai Kahn Singh Nabha's Mahan Kosh",
    summary:
      "Scholars of the Singh Sabha spearheaded modern Gurmukhi printing, historical recovery, Khalsa educational colleges, and landmark lexicography culminating in Bhai Kahn Singh Nabha's Gurshabad Ratnakar Mahan Kosh (1930).",
    place: "Amritsar & Nabha",
    region: "Punjab",
    personalities: ["Bhai Kahn Singh Nabha", "Bhai Vir Singh Ji", "Prof. Puran Singh"],
    connectedManuscripts: [
      { title: "Mahan Kosh & Classical Literature", href: "/exhibitions" },
      { title: "Academic Sources & Archives", href: "/sources" },
    ],
    references: [
      { kind: "primary", citation: "Bhai Kahn Singh Nabha, Hum Hindu Nahin (1898) & Mahan Kosh (1930)" },
      {
        kind: "secondary",
        citation: "Harjot Oberoi, The Construction of Religious Boundaries (Oxford, 1994); J. S. Grewal",
      },
    ],
  },
  {
    id: "hist-1925-gurdwara-act",
    yearSort: 1925,
    dateLabel: "1920–1925 CE",
    period: "reform_era",
    title: "Gurdwara Reform Movement (Akali Lehar) & Non-Violent Satyagraha",
    summary:
      "Peaceful non-violent Sikh agitation at Nankana Sahib, Guru Ka Bagh, and Jaito restored community stewardship of historic Gurdwaras through the Sikh Gurdwaras Act (1925).",
    place: "Nankana Sahib & Amritsar",
    region: "Colonial Punjab",
    personalities: ["Sardar Kharak Singh", "Master Tara Singh"],
    connectedManuscripts: [
      { title: "20th-Century Archival Photography", href: "/exhibitions" },
    ],
    references: [
      { kind: "primary", citation: "The Sikh Gurdwaras Act (Punjab Act VIII of 1925)" },
      {
        kind: "secondary",
        citation: "Mohinder Singh, The Akali Movement (Macmillan, 1978)",
      },
    ],
  },
  {
    id: "hist-1947-modern-panth",
    yearSort: 1947,
    dateLabel: "1947–Present",
    period: "modern_panth",
    title: "Partition Displacement, Preservation of Kartarpur & Global Sangat",
    summary:
      "The 1947 Partition divided Punjab's sacred sites across India and Pakistan; subsequent decades saw global Sikh diaspora Gurdwaras, digitised BaniDB manuscript archives, and the 2019 Kartarpur Corridor opening.",
    place: "Punjab & Global Diaspora",
    region: "Global",
    personalities: ["Dr. Ganda Singh", "Prof. Harbans Singh"],
    connectedManuscripts: [
      { title: "Research Studio Archives", href: "/research" },
      { title: "Learn Sikhi Historical Sources", href: "/sources" },
    ],
    references: [
      {
        kind: "secondary",
        citation: "J. S. Grewal, Historical Writings on the Sikhs; Ganda Singh Panjab Past & Present Journal",
      },
    ],
  },
];
