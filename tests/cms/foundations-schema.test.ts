/**
 * Synthetic records only. The same checks run against the private research data in the
 * private repository.
 */
import { describe, expect, it } from "vitest";
import {
  commonsImageSrc,
  getNeighbourhood,
  isApprovedImageUrl,
  isSafeHttpsUrl,
  isValidId,
  supplementForGraph,
  validateAndFilterGraph,
  type KhojiSupplement,
} from "@/lib/foundations/foundations-schema";
import { getPublishedFoundations } from "@/lib/foundations/published-foundations";
import published from "@/data/foundations/published.json";

type Review = "draft" | "held" | "approved";

const node = (id: string, review: Review, extra: Record<string, unknown> = {}) => ({
  id, type: "idea", title: `Title ${id}`, aliases: [], periodLabel: null, startYear: null, endYear: null,
  summary: `Synthetic summary ${id}`, modernName: null, location: null, evidence: "documented",
  sourceIds: ["src-a"], imageId: null, review, ...extra,
});
const edge = (id: string, from: string, to: string, review: Review, extra: Record<string, unknown> = {}) => ({
  id, from, to, relation: "related-idea", label: `Label ${id}`, evidence: "documented",
  sourceIds: ["src-a"], review, ...extra,
});
const source = (id: string, extra: Record<string, unknown> = {}) => ({
  id, creator: "Test", title: `Source ${id}`, publisher: null, date: null, locator: null,
  url: "https://example.com/source", sourceType: "test", limitations: null, ...extra,
});
const image = (id: string, subjectId: string, review: Review, extra: Record<string, unknown> = {}) => ({
  id, subjectId, caption: "Synthetic picture", creator: "Test",
  sourcePage: "https://commons.wikimedia.org/wiki/File:Synthetic_test.jpg", licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/", credit: "Test / CC BY 4.0",
  modifications: null, review, ...extra,
});

const mixed = {
  nodes: [
    node("ok-one", "approved", { imageId: "img-ok" }),
    node("ok-two", "approved"),
    node("draft-one", "draft"),
    node("held-one", "held"),
  ],
  edges: [
    edge("ok-link", "ok-one", "ok-two", "approved"),
    edge("draft-link", "ok-one", "ok-two", "draft"),
    edge("link-to-held", "ok-one", "held-one", "approved"),
    edge("link-to-draft", "ok-one", "draft-one", "approved"),
  ],
  sources: [source("src-a"), source("src-unused", { limitations: "Synthetic private note" })],
  images: [image("img-ok", "ok-one", "approved"), image("img-held", "ok-two", "held")],
};

describe("Foundations record checks", () => {
  it("checks IDs, web addresses and image hosts", () => {
    expect(isValidId("a-valid-id")).toBe(true);
    for (const bad of ["Not_Valid", "trailing-", "", null]) expect(isValidId(bad)).toBe(false);

    expect(isSafeHttpsUrl("https://example.com/page?page=3")).toBe(true);
    for (const bad of [
      "http://example.com/", "javascript:alert(1)", "data:text/html,<script>alert(1)</script>",
      "https://user:pass@example.com/", "https://example.com/?utm_source=x", "https://example.com/?user_id=7",
    ]) expect(isSafeHttpsUrl(bad)).toBe(false);

    expect(isApprovedImageUrl("https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg")).toBe(true);
    expect(isApprovedImageUrl("https://images.example.com/photo.jpg")).toBe(false);
    expect(isApprovedImageUrl("/__test-fixtures__/x.jpg")).toBe(false);
    expect(isApprovedImageUrl("/__test-fixtures__/../secret.jpg", true)).toBe(false);
  });

  it("publishes approved records only, with nothing left over from the rest", () => {
    const { graph, hasContent } = getPublishedFoundations(mixed);
    expect(hasContent).toBe(true);
    expect(graph.nodes.map((n) => n.id)).toEqual(["ok-one", "ok-two"]);
    expect(graph.edges.map((e) => e.id)).toEqual(["ok-link"]);
    expect(graph.images.map((i) => i.id)).toEqual(["img-ok"]);
    const text = JSON.stringify(graph);
    for (const hidden of ["draft-one", "held-one", "draft-link", "link-to-", "img-held", "src-unused", "private note"]) {
      expect(text).not.toContain(hidden);
    }
  });

  it("never shows a held record, even where drafts are allowed", () => {
    const { graph } = validateAndFilterGraph(mixed, { includeDrafts: true });
    expect(graph.nodes.map((n) => n.id)).toEqual(["ok-one", "ok-two", "draft-one"]);
    expect(JSON.stringify(graph)).not.toMatch(/held-one|img-held/);
  });

  it("rejects an approved record or link that has no valid source", () => {
    const { graph } = getPublishedFoundations({
      nodes: [node("ok-one", "approved"), node("ok-two", "approved"), node("no-source", "approved", { sourceIds: ["missing"] })],
      edges: [edge("no-source-link", "ok-one", "ok-two", "approved", { sourceIds: [] })],
      sources: [source("src-a")], images: [],
    });
    expect(graph.nodes.map((n) => n.id)).toEqual(["ok-one", "ok-two"]);
    expect(graph.edges).toEqual([]);
  });

  it("rejects repeated IDs, broken links, self-links and pictures that cannot be credited", () => {
    const { graph, errors } = validateAndFilterGraph({
      nodes: [node("ok-one", "approved", { imageId: "img-bad" }), node("ok-two", "approved", { imageId: "img-uncredited" }), node("ok-one", "approved")],
      edges: [edge("ok-two", "ok-one", "ok-two", "approved"), edge("orphan", "ok-one", "nowhere", "approved"), edge("loop", "ok-one", "ok-one", "approved")],
      sources: [source("src-a")],
      images: [image("img-bad", "ok-one", "approved", { sourcePage: "https://images.example.com/a.jpg" }), image("img-uncredited", "ok-two", "approved", { credit: " " })],
    });
    expect(errors.length).toBeGreaterThanOrEqual(5);
    expect(graph.nodes.map((n) => [n.id, n.imageId])).toEqual([["ok-one", null], ["ok-two", null]]);
    expect(graph.edges).toEqual([]);
    expect(graph.images).toEqual([]);
  });

  it("drops supplement entries for records that are not visible", () => {
    const { graph } = getPublishedFoundations(mixed);
    const supplement = { topics: {}, quiz: [], milestones: [], comparisons: {}, service: [], nodeMeta: { "ok-one": {}, "held-one": { buildingNote: "x" } } } as KhojiSupplement;
    expect(Object.keys(supplementForGraph(supplement, graph).nodeMeta)).toEqual(["ok-one"]);
  });

  it("keeps same-period comparisons apart from historical links", () => {
    const { graph } = getPublishedFoundations({
      nodes: ["a", "b", "c"].map((x) => node(`n-${x}`, "approved")),
      edges: [edge("e-1", "n-a", "n-b", "approved"), edge("e-2", "n-a", "n-c", "approved", { relation: "contemporary-with" })],
      sources: [source("src-a")], images: [],
    });
    const near = getNeighbourhood(graph, "n-a");
    expect(near.historical.map((l) => l.node.id)).toEqual(["n-b"]);
    expect(near.comparisons.map((l) => l.node.id)).toEqual(["n-c"]);
  });

  it("turns a Commons file page into the picture itself, and nothing else", () => {
    expect(commonsImageSrc("https://commons.wikimedia.org/wiki/File:Synthetic_test,_one.jpg")).toBe(
      "https://commons.wikimedia.org/wiki/Special:FilePath/Synthetic_test%2C_one.jpg?width=1200"
    );
    for (const bad of ["https://evil.example.com/wiki/File:X.jpg", "http://commons.wikimedia.org/wiki/File:X.jpg", "https://commons.wikimedia.org/wiki/Main_Page"]) {
      expect(commonsImageSrc(bad)).toBeNull();
    }
  });
});

describe("the published Foundations file", () => {
  it("holds approved records only and passes every check", () => {
    const all = [...published.nodes, ...published.edges, ...published.images] as Array<{ review: string }>;
    expect(all.filter((r) => r.review !== "approved")).toEqual([]);
    const { errors, graph } = validateAndFilterGraph(published);
    expect(errors).toEqual([]);
    expect(graph.nodes.length).toBe(published.nodes.length);
  });
});
