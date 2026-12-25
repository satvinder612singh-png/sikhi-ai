/** The periods used to group events and places. Kept apart from the entries, so a page can use one without the other. */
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
