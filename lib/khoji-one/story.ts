import type { Node } from "./types";

export const SIKH = (n: Node) => Boolean(n.tr?.includes("sikh") || (n.g?.length && n.kind === "event" && !n.tr?.length));
const open = (n: Node) => !n.priv && !n.hid && n.y0 !== undefined;
/** The order of time, for one kind of history: the events of the Timeline, or what happened in the rest of the world. */
export function storyLine(nodes: Node[], kind: "event" | "world"): Node[] { return nodes.filter((n) => open(n) && (kind === "world" ? n.kind === "world" && !SIKH(n) : (n.kind === "event" || (n.kind === "world" && SIKH(n))) && (SIKH(n) || Boolean(n.tr?.includes("punjab")) || !n.tr?.length))).sort((a, b) => a.y0! - b.y0! || a.label.localeCompare(b.label)); }
/** What stands nearest to a year. Something long that was going on then also counts. */
export function around(list: Node[], y: number, span: number, most: number): Node[] { return list.filter((n) => Math.abs(n.y0! - y) <= span || (n.y1 !== undefined && n.y0! <= y && n.y1 >= y && n.y1 - n.y0! < 40)).sort((p, q) => Math.abs(p.y0! - y) - Math.abs(q.y0! - y) || p.y0! - q.y0! || p.label.localeCompare(q.label)).slice(0, most); }
/** Kinds of record that open in the reader for one record. Chapters have their own, and the Gurus have their own pages. */
export const canRead = (n: Pick<Node, "kind" | "priv" | "hid">) => !n.priv && !n.hid && ["event", "world", "person", "place", "teaching", "power", "community", "journey", "debate"].includes(n.kind);
