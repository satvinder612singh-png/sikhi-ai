import "server-only";
import { redirect } from "next/navigation";
import { readOne } from "./store";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { isClosedHref } from "@/lib/page-visibility";

/** Keep existing routes usable when the new collection is closed. */
export async function publicPath(from: string, to: string) {
  const closed = await readHiddenPages();
  if (![from, "/khoji", to.split("?")[0]].some(p => isClosedHref(p, closed)) && (await readOne()).open) redirect(to);
}
