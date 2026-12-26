import type { ThemeSide } from "@/lib/khoji-design/settings";

/** Colours a reader can give the Knowledge Map alone, whatever the rest of the site looks like. */
export interface GraphLook { id: string; label: string; side: ThemeSide; bg: string; ink: string; accent: string }
export const GRAPH_LOOKS: GraphLook[] = [
  { id: "candle", label: "Candlelight", side: "dark", bg: "#1c1813", ink: "#f1e8d4", accent: "#dcb35c" },
  { id: "night", label: "Night sky", side: "dark", bg: "#0b1522", ink: "#e8eff6", accent: "#86c5ee" },
  { id: "forest", label: "Deep forest", side: "dark", bg: "#0f1d16", ink: "#e7f2ea", accent: "#8fd6a8" },
  { id: "paper", label: "Paper", side: "light", bg: "#f8f2e3", ink: "#2b2113", accent: "#8a5a14" },
  { id: "garden", label: "Garden", side: "light", bg: "#f0f7f0", ink: "#17291e", accent: "#1f7046" },
  { id: "clear", label: "White", side: "light", bg: "#ffffff", ink: "#1a2332", accent: "#1f5f8b" },
];
