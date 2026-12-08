import "server-only";

import { createHash } from "node:crypto";
import type { NitnemScriptureEdition } from "./types";

interface EditorialApproval {
  sha256: string;
  reviewer: string;
  reviewedOn: string;
  reviewReference: string;
}

// Keys identify the composition and edition. See docs/nitnem-scripture.md.
const approvals: Readonly<Partial<Record<string, EditorialApproval>>> = {};

const candidates: readonly NitnemScriptureEdition[] = [];

export function getApprovedNitnemScripture(): NitnemScriptureEdition[] {
  return candidates.filter((edition) => {
    const approval = approvals[`${edition.baniId}:${edition.version}`];
    if (!approval?.reviewer.trim() || !approval.reviewedOn.trim() || !approval.reviewReference.trim()) {
      return false;
    }

    const sha256 = createHash("sha256").update(JSON.stringify(edition), "utf8").digest("hex");
    return approval.sha256 === sha256;
  });
}
