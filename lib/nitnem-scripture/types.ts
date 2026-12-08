export interface NitnemScriptureEdition {
  baniId: number;
  version: string;
  sourceLabel: string;
  sourceUrl: string;
  sections: readonly {
    title: string;
    gurmukhiTitle: string;
    lines: readonly {
      id: string;
      ang: number;
      text: string;
    }[];
  }[];
}
