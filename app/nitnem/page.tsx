import type { Metadata } from "next";
import { NitnemSanctuary } from "@/components/nitnem/nitnem-sanctuary";

export const metadata: Metadata = {
  title: "Personal Nitnem Sanctuary | Learn Sikhi",
  description:
    "Calm, independent daily Nitnem sanctuary organized across Morning, Evening, Night, Extended, and Personal Baanis with verified source links, historical recension context, and Kirtan audio.",
};

export const dynamic = "force-dynamic";

export default function NitnemPage() {
  const inlineGurbaniPermitted =
    process.env.NITNEM_SOURCE_PERMISSION_CONFIRMED === "true";

  return <NitnemSanctuary inlineGurbaniPermitted={inlineGurbaniPermitted} />;
}
