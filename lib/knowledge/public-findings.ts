/**
 * What the audits of the first chapters reported, in words a reader can use. These sentences report a mistake; they do
 * not change the chapter. The audits are research too, so each is given as their finding and not as the last word.
 */
export const PUBLIC_FINDINGS: Record<string, string> = {
  "H08A-M001": "One line of Gurbani is given under the wrong Raag. The audit found Raag Ramkali, not Bilaval.",
  "H08A-M002": "One line of Gurbani was copied with the wrong spelling and the wrong Ang. The audit found Ang 757, not 756. The line is left out here until it has been checked.",
  "H08A-M003": "The Narapatijayacharyasvarodaya was finished in 1176, not in the ninth century.",
  "H08A-M004": "One linked video is not a reliable source.",
  "H08A-M005": "The Salok on Ang 466 is by Guru Angad Dev Ji, not Guru Nanak Dev Ji.",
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
  "H08A-M026": "One line of Gurbani was left out of a quotation from Ang 1350 without saying so, and Guru Angad Dev Ji is not named as an author where he should be.",
  "H08A-M027": "Another source used in this chapter gives 1976, not 1982, for the Kupondole Gurdwara.",
  "H08A-M028": "The map position given for Nanakmatta is only approximate, and better measurements exist.",
  "H08A-M029": "One quotation from Mann is not in his exact words.",
  "H08A-M030": "The springs at Manikaran have been measured at up to 96°C, hotter than this chapter says.",
  "H08A-M033": "The full moon of Katak in 1469 fell on 20 October. Sources give the battle of Panipat as 20 or 21 April 1526.",
  "H08A-M034": "Bidar became formally independent in 1527 to 1528, and sources give different years for the reign of Afonso I.",
  "GAYA-A001": "The lines on Ang 358 are one Shabad with four parts, not two separate compositions.",
  "GAYA-A004": "Bhai Gurdas Ji is quoted without his own entry in the list of sources.",
  "H1H-A001": "The gap in Babur’s memoirs is described too loosely, and the main edition is not linked.",
  "H1H-A002": "The line and section details for Ang 418, 722 and 1288 are not complete.",
  "H1H-A003": "The map positions in this chapter are approximate and not yet checked.",
  "H1H-A004": "Two picture references do not point to an exact record.",
  "H1H-A006": "The spelling and the place of one word on Ang 418 still need a check against a printed copy.",
};
/** Where a reported mistake stands, when the audit described it and did not quote it. */
export const FOUND_AT: Record<string, string[]> = { "H08A-M002": ["Ang 756"], "H08A-M005": ["Asa di Vaar, Ang 466"], "H08A-M026": ["continuing on Ang 1350"] };
/** Reported about the chapter as a whole, so a label on single words would mislead. */
export const WHOLE_CHAPTER = new Set(["H08A-M009", "H08A-M013"]);
/** Gurbani that is known to be misspelt is left out until a person has checked it. It is never respelt here. */
export const HELD_GURBANI = { misspelt: "ਲਹੰਨ੍ਰਿ", note: "[This line of Gurbani is left out until it has been checked. Please read Ang 757 in a verified source.]" };
