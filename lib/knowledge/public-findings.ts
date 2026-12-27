/**
 * What the audits of the first chapters reported, in words a reader can use. These sentences report a mistake; they do
 * not change the chapter. The audits are research too, so each is given as their finding and not as the last word.
 */
/** Findings about Gurbani are not listed: they stay private until a person has confirmed them. */
export const PUBLIC_FINDINGS: Record<string, string> = {
  "H08A-M003": "The Narapatijayacharyasvarodaya was finished in 1176, not in the ninth century.",
  "H08A-M004": "One linked video is not a reliable source.",
  "H08A-M006": "The 1966 interview with Tarungpa Tulku was read in a shortened reprint, so this chapter leaves out part of what he said.",
  "H08A-M007": "An earlier printed account exists, in The Sikh Review for January 1965.",
  "H08A-M008": "Lhatsun Namkha Jigme lived from 1597 to 1654, not 1595 to 1650.",
  "H08A-M009": "The chapter does not say how the 2023 Sikkim High Court case ended. The audit found that it was dismissed.",
  "H08A-M010": "The years given for Rana Bahadur Shah’s exile are wrong. He lived in Varanasi from 1800 to 1804.",
  "H08A-M011": "One archive record was set aside by mistake. It names a disciple of the Nanak Math.",
  "H08A-M012": "Jaya Prakash Malla died in 1769, not 1768.",
  "H08A-M013": "Several claims are called “Established” although nobody had opened their sources.",
  "H08A-M014": "Nanak Prakash was completed in 1823. The B40 reference for Gorakhmata has not been confirmed.",
  "H08A-M015": "The map position given for Achal is really Batala town.",
  "H08A-M016": "Some mistakes from the earlier Himalayan chapters are repeated here.",
  "H08A-M019": "Some rows of the timeline join events that do not belong together.",
  "H08A-M020": "The death year of Chaitanya Mahaprabhu is 1533, not 1534.",
  "H08A-M021": "Most rows are marked “High” confidence although nobody had opened their sources.",
  "H08A-M022": "Nanak Prakash was completed in 1823, one quotation is not exact, and one page number is not confirmed.",
  "H08A-M023": "Shams ud-Din Iraqi died in 1525 or 1526, not 1527.",
  "H08A-M024": "The chapter names two different trees for Datun Sahib, and the Jama Masjid in Leh dates from 1666 to 1667.",
  "H08A-M025": "One linked video is a personal travel video and not a source.",
  "H08A-M027": "Another source used in this chapter gives 1976, not 1982, for the Kupondole Gurdwara.",
  "H08A-M028": "The map position given for Nanakmatta is only approximate, and better measurements exist.",
  "H08A-M029": "One quotation from Mann is not in his exact words.",
  "H08A-M030": "The springs at Manikaran have been measured at up to 96°C, hotter than this chapter says.",
  "H08A-M033": "The full moon of Katak in 1469 fell on 20 October. Sources give the battle of Panipat as 20 or 21 April 1526.",
  "H08A-M034": "Bidar became formally independent in 1527 to 1528, and sources give different years for the reign of Afonso I.",
  "H1H-A001": "The gap in Babur’s memoirs is described too loosely, and the main edition is not linked.",
  "H1H-A003": "The map positions in this chapter are approximate and not yet checked.",
  "H1H-A004": "Two picture references do not point to an exact record.",
};
/** Reported about the chapter as a whole, so a label on single words would mislead. */
export const WHOLE_CHAPTER = new Set(["H08A-M009", "H08A-M013"]);
/** Stands where Gurbani, or a held statement, is left out. It says that something is missing, never what the correction is. */
export const LEFT_OUT = "[A passage is left out here until it has been checked.]";
/** Kept with the private research: where some mistakes stand, and Gurbani that must not be shown. */
export type EditionNotes = { foundAt: Record<string, string[]>; neverShow: string[]; /** Where a correction stands that is not marked in public. For the Founder’s list only. */ placedAt?: Record<string, string[]>; /** When given, no record, link, source or event is made public that is not in this list. */ already?: { records: string[]; links: string[]; sources: string[]; events: string[] } };
