/**
 * Publications (SikhStacksHub) and SikhInterest (CommunityHub) show only
 * records the server returned: no sample articles or pins, no invented
 * creators, no fixed or device-only engagement totals. Each feed has its own
 * loading, empty and error (with retry) state.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { EN_DICTIONARY } from "@/lib/i18n/en";
import { PA_DICTIONARY, PA_STRINGS_REQUIRING_HUMAN_REVIEW } from "@/lib/i18n/pa";

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

const SIKHSTACKS = read("components/sikhstacks/sikhstacks-hub.tsx");
const COMMUNITY = read("components/community/community-hub.tsx");

describe("public community feeds show only real records", () => {
  it.each([
    ["SikhStacksHub", SIKHSTACKS],
    ["CommunityHub", COMMUNITY],
  ])("%s does not import sample or editorial-review content", (_name, src) => {
    expect(src).not.toMatch(/starter-community-content/);
    expect(src).not.toMatch(/editorial-review/);
    expect(src).not.toMatch(/\bSTARTER_[A-Z_]+/);
  });

  it("Publications shows no vote total (there is no server-side tally)", () => {
    expect(SIKHSTACKS).not.toMatch(/upvote/i);
    expect(SIKHSTACKS).not.toMatch(/ArrowBigUp/);
  });

  it("SikhInterest shows no saves total and does not change one on this device", () => {
    expect(COMMUNITY).not.toMatch(/\{item\.pin\.savesCount\}/);
    expect(COMMUNITY).not.toMatch(/savesCount:\s*p\.savesCount\s*[+-]/);
    expect(COMMUNITY).not.toMatch(/savesCount:\s*Number\(row\.likes_count/);
  });

  it("pin bylines link to a profile only by account id", () => {
    expect(COMMUNITY).not.toMatch(/item\.pin\.authorHandle \|\| item\.byline/);
    expect(COMMUNITY).toMatch(/\/u\/\$\{encodeURIComponent\(item\.pin\.authorId\)\}/);
  });

  it.each([
    ["SikhStacksHub", SIKHSTACKS],
    ["CommunityHub", COMMUNITY],
  ])("%s has separate loading, empty and retryable error states", (_name, src) => {
    expect(src).toMatch(/<FeedLoadingState/);
    expect(src).toMatch(/<FeedEmptyState/);
    expect(src).toMatch(/<FeedErrorState/);
    expect(src).toMatch(/onRetry=/);
    expect(src).not.toMatch(/starters? remain (displayed|visible)/i);
  });

  it("every feed state message has a Punjabi draft that is flagged for human review", () => {
    const feedKeys = Object.keys(EN_DICTIONARY).filter((k) => k.startsWith("feed."));
    expect(feedKeys.length).toBeGreaterThan(10);
    for (const key of feedKeys) {
      const pa = PA_DICTIONARY[key as keyof typeof PA_DICTIONARY];
      expect(pa, key).toBeTruthy();
      expect(PA_STRINGS_REQUIRING_HUMAN_REVIEW.has(key as never), key).toBe(true);
    }
  });
});
