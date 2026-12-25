import type { Firestore } from "firebase-admin/firestore";
import { founderOnly, reply } from "@/lib/founder/access";

export { reply };
/** Runs a research action for the Founder only (see founderOnly). */
export const asFounder = (req: Request, action: (db: Firestore, uid: string) => Promise<Response>): Promise<Response> => founderOnly(req, ({ db, uid }) => action(db, uid));
