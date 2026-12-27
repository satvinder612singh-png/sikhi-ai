import type { Metadata } from "next";
import { hideableLayout } from "@/lib/page-visibility-server";
import "../discover.css";
import "./stacks.css";

export const metadata: Metadata = {
  title: "SikhStacks · LearnSikhi",
};
export const dynamic = "force-dynamic";
export default hideableLayout("/sikhstacks");
