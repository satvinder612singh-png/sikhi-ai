import React, { Suspense } from "react";
import { ResearchStudioWorkspace } from "@/components/research/research-studio-workspace";

export default function ResearchStudioPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-12 text-center font-serif">Loading Learn Sikhi Research Studio…</div>}>
      <ResearchStudioWorkspace />
    </Suspense>
  );
}
