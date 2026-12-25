"use client";

import { Plus } from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { useCurrentUserRole } from "@/lib/admin-command";
import { collectionOf } from "@/lib/collections";

/** “Add an event”, shown only while the Founder is editing the page. Visitors never receive anything from it. */
export function AddEntry({ collection: id }: { collection: string }) {
  const cms = useVisualCms(), { isAdmin } = useCurrentUserRole(), collection = collectionOf(id);
  if (!cms.editMode || !isAdmin || !collection?.canAdd) return null;
  const add = () => { const made = `${id}-${Date.now().toString(36)}`; cms.addRecord(id, made, {}); window.dispatchEvent(new CustomEvent("cms:open-entry", { detail: { collection: id, id: made } })); };
  return <button type="button" data-cms-ui onClick={add} style={{ gridColumn: "1 / -1", justifySelf: "start" }} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#141413] px-5 text-sm font-semibold text-white"><Plus size={17} aria-hidden />Add {/^[aeiou]/.test(collection.one) ? "an" : "a"} {collection.one}</button>;
}
