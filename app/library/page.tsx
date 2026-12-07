import type { Metadata } from "next";
import { UniversalLibraryLazy } from "@/components/library/universal-library-lazy";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Universal Digital Sikh Library & Archive Catalogue | Learn Sikhi",
  description:
    "Explore Sikh historical works, Puratan manuscripts, Internet Archive books, and Google Drive scholarly PDFs with internal reader support, academic citations, Study Circle reading lists, and Digitisation links.",
};

export default function LibraryPage() {
  return <UniversalLibraryLazy />;
}
