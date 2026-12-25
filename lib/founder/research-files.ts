/** Checks on a file the Founder adds. Safe to load in a browser. */
export const MAX_FILE = 900_000;
export function invalidDocument({ title, markdown }: { title: string; markdown: string }): string | null {
  if (title.trim().length < 2) return "Give the file a title.";
  if (markdown.trim().length < 20) return "The file has no text.";
  if (new TextEncoder().encode(markdown).length > MAX_FILE) return "The file is too large. Split it into parts of up to 900 KB each.";
  return null;
}
