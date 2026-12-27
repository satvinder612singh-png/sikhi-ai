import type { PaperSection } from "./types";

/** What the research means by its own grades. */
export const GRADES: Record<string, string> = {
  E1: "Written at the time", E2: "Written later, but historical", E3: "Traditional account", E4: "Traditional account", E5: "A scholar’s interpretation", E6: "Disputed", E7: "Not yet verified",
};
export const gradesIn = (sections: PaperSection[]) => [...new Set(sections.flatMap((s) => s.markdown.match(/\bE[1-7]\b/g) ?? []))].sort();
