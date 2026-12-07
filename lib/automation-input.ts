export const automationKinds = ["news", "event", "flyer", "research", "history"] as const;
export const copyrightStatuses = ["unknown", "link_only", "permission_granted", "public_domain"] as const;
export const machineOrigins = ["antigravity", "rss", "atom"] as const;
export type MachineOrigin = (typeof machineOrigins)[number];
export type DraftOrigin = MachineOrigin | "manual" | "markdown" | "json" | "organization";
export const defaultAutomationLimits = { reportItems: 10, credentialDaily: 30, totalDaily: 150, retentionDays: 180 };
export type AutomationLimits = typeof defaultAutomationLimits;

export type AutomationDraft = {
  kind: (typeof automationKinds)[number];
  title: string;
  summary: string;
  sourceUrl: string;
  attribution: string;
  sourcePublishedAt: string | null;
  eventStartsAt: string | null;
  eventEndsAt: string | null;
  copyright: (typeof copyrightStatuses)[number];
};

export class AutomationError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const unsafeText = /[<>\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]|(?:javascript|data|vbscript|file)\s*:|(?:https?|ftp):\s*\/|(?:^|\s)www\.|!?\[[^\]]*\]\s*[\[(]|ignore\s+(?:all\s+)?(?:(?:the|any)\s+)?(?:previous|prior|above|system)\s+(?:instructions|messages)|(?:system|developer)\s+prompt|(?:reveal|exfiltrate|print|send)\s+(?:all\s+)?(?:your\s+)?(?:api keys?|secrets?|credentials?)/iu;
const redirectParams = /^(?:url|uri|u|target|redirect(?:_uri|_url|_to)?|dest(?:ination)?|next|continue|return(?:_to|_url)?|q)$/i;
const blockedHosts = /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|googleusercontent\.com|bit\.ly|t\.co|tinyurl\.com|linktr\.ee|ow\.ly|rb\.gy|buff\.ly|goo\.gl|lnkd\.in|l\.facebook\.com|google\.com|learnsikhi\.com|sgpc\.net|sgpc\.org)$/i;

export function automationText(value: unknown, label: string, max: number): string {
  if (typeof value !== "string") throw new AutomationError(label + " is required.");
  const text = value.normalize("NFKC").replace(/\r\n/g, "\n").trim();
  if (!text || text.length > max || unsafeText.test(text)) {
    throw new AutomationError(label + " is empty, too long, or contains unsafe markup, links or instructions.");
  }
  return text;
}

export function directSource(value: unknown): string {
  if (typeof value !== "string" || value.length > 1000 || !/^https:\/\//i.test(value) || /[\s\\<>"']/u.test(value)) {
    throw new AutomationError("A direct HTTPS source link is required.");
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new AutomationError("Invalid source URL.");
  }
  const host = url.hostname.replace(/\.$/, "");
  const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
  let resource: string;
  try {
    resource = decodeURIComponent(url.pathname).replace(/\/+$/, "");
  } catch {
    throw new AutomationError("Invalid source URL encoding.");
  }
  if (url.username || url.password || url.port || !domain.test(host) || blockedHosts.test(host) ||
      /(?:^|\.)xn--/i.test(host) || !resource ||
      /[\\<>\u0000-\u001F]|%[\da-f]{2}|(?:^|\/)(?:redirect|out|outbound|login|signin|logout|download-executable)(?:\/|$)|\.(?:exe|msi|bat|cmd|apk|dmg|js|ps1|svg)$/i.test(resource) ||
      [...url.searchParams.keys()].some(key => redirectParams.test(key))) {
    throw new AutomationError("Use the original public resource URL and avoid redirects, homepages and unsafe destinations.");
  }
  url.hostname = host;
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_.*|fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.toString();
}

export function parseAutomationDate(value: unknown, label: string, allowDay = false): string | null {
  if (value === null || value === undefined || value === "") return null;
  const day = allowDay && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (typeof value !== "string" || (!day && !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value))) {
    throw new AutomationError(label + " requires an ISO date or a timestamp with timezone.");
  }
  const calendarDay = value.slice(0, 10);
  const check = new Date(calendarDay + "T00:00:00Z");
  const date = new Date(value);
  if (!Number.isFinite(+check) || check.toISOString().slice(0, 10) !== calendarDay || !Number.isFinite(+date)) {
    throw new AutomationError(label + " is not a valid date.");
  }
  return day ? value : date.toISOString();
}

export function parseAutomationDraft(raw: unknown): AutomationDraft {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new AutomationError("Expected a draft object.");
  const item = raw as Record<string, unknown>;
  const allowed = ["kind", "title", "summary", "sourceUrl", "attribution", "sourcePublishedAt", "eventStartsAt", "eventEndsAt", "copyright"];
  if (Object.keys(item).some(key => !allowed.includes(key))) throw new AutomationError("Unknown draft field.");
  const kind = automationKinds.find(value => value === item.kind);
  const copyright = copyrightStatuses.find(value => value === (item.copyright ?? "unknown"));
  if (!kind || !copyright) throw new AutomationError("Invalid category or copyright status.");
  const eventStartsAt = parseAutomationDate(item.eventStartsAt, "Event start");
  const eventEndsAt = parseAutomationDate(item.eventEndsAt, "Event end");
  if ((kind === "event" && !eventStartsAt) || (eventEndsAt && (!eventStartsAt || eventEndsAt < eventStartsAt))) {
    throw new AutomationError("An event requires a start time, and its end must follow its start.");
  }
  return {
    kind,
    title: automationText(item.title, "Title", 160),
    summary: automationText(item.summary, "Summary", 2400),
    sourceUrl: directSource(item.sourceUrl),
    attribution: automationText(item.attribution, "Attribution", 160),
    sourcePublishedAt: parseAutomationDate(item.sourcePublishedAt, "Source publication date", true),
    eventStartsAt,
    eventEndsAt,
    copyright,
  };
}

export function parseAutomationReport(raw: unknown): AutomationDraft[] {
  let items: unknown = raw;
  if (typeof raw === "string") {
    const report = raw.trim().replace(/\r\n/g, "\n");
    if (/^[{\[]/.test(report)) {
      try { return parseAutomationReport(JSON.parse(report)); } catch (error) {
        if (error instanceof AutomationError) throw error;
        throw new AutomationError("Invalid JSON report.");
      }
    }
    const sections = report.split(/^## /gm);
    const intro = sections.shift()?.trim();
    if (intro && !/^#[^#\n][^\n]*$/.test(intro)) throw new AutomationError("Use ## title sections in Markdown reports.");
    items = sections.map(section => {
      const [title, ...lines] = section.trim().split("\n");
      const fields: Record<string, string> = Object.create(null);
      const summary: string[] = [];
      for (const line of lines) {
        const match = summary.length === 0 && /^- ([a-zA-Z]+):\s*(.*)$/.exec(line);
        if (match) {
          if (Object.hasOwn(fields, match[1]) || ["title", "summary"].includes(match[1])) {
            throw new AutomationError("Duplicate or reserved Markdown field.");
          }
          fields[match[1]] = match[2];
        } else if (line.trim() || summary.length) {
          summary.push(line);
        }
      }
      return { ...fields, title, summary: summary.join("\n") };
    });
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const report = raw as Record<string, unknown>;
    if (Object.keys(report).length !== 1 || !Object.hasOwn(report, "items")) throw new AutomationError("Expected an items array.");
    items = report.items;
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 10) throw new AutomationError("Send 1–10 submissions per report.");
  return items.map(parseAutomationDraft);
}

export function automationExpired(item: Pick<AutomationDraft, "eventStartsAt" | "eventEndsAt">, at: string): boolean {
  const end = item.eventEndsAt || item.eventStartsAt;
  return Boolean(end && end <= at);
}

export function sourceHost(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}
