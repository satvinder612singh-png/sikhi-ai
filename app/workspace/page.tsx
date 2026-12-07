import React, { Suspense } from "react";
import { PersonalWorkspaceClient } from "@/components/workspace/personal-workspace";

export default function PersonalWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-12 text-center font-serif">
          Loading Personal Study Workspace…
        </div>
      }
    >
      <PersonalWorkspaceClient />
    </Suspense>
  );
}
