export interface NitnemScriptureEdition {
  baniId: number;
  version: string;
  order?: number;
  slug?: string;
  slot?: string;
  titleEn?: string;
  titlePa?: string;
  publisher?: string;
  tradition?: string;
  sourcePages?: string;
  verificationNote?: string;
  sourceLabel: string;
  sourceUrl: string;
  sections: readonly {
    title: string;
    gurmukhiTitle: string;
    lines: readonly {
      id: string;
      ang: number;
      sourcePage?: number;
      text: string;
    }[];
  }[];
}
