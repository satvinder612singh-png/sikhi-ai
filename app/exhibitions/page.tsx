import type { Metadata } from "next";
import { DigitalExhibitionsGallery } from "@/components/exhibitions/digital-exhibitions-gallery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Digital Heritage Exhibitions — Manuscripts, Instruments & Art",
  description:
    "Explore Puratan Sikh manuscripts, historical paintings, photography, classical instruments, sacred architecture, and literature with verified citations.",
};

export default function DigitalExhibitionsPage() {
  return <DigitalExhibitionsGallery />;
}
