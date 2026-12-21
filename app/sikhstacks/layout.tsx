import type { Metadata } from "next";
import "../discover.css";
import "./stacks.css";

export const metadata: Metadata = {
  title: "SikhStacks · LearnSikhi",
};

export default function StacksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
