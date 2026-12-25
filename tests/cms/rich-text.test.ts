/** Article text: what the editor keeps, and what readers are shown. Synthetic text only. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText } from "@/components/rich-text/rich-text";
import { countWords, headingsOf, parseMarkdown } from "@/lib/rich-text/markdown";
import { fromMarkdown, sliceOf, toMarkdown } from "@/lib/rich-text/schema";

const html = (source: string, contents = false) => renderToStaticMarkup(createElement(RichText, { source, contents }));
const again = (source: string) => toMarkdown(fromMarkdown(source));
const ARTICLE = `## The first part

A paragraph with **bold**, *italic*, a [link](https://example.test/a) and a note.[^one]

> ਪਹਿਲੀ ਸਤਰ ਨਮੂਨਾ ॥
> ਦੂਜੀ ਸਤਰ ਨਮੂਨਾ ॥੧॥
>
> *Synthetic source, Ang 1*

| Place | Year | Note |
| :--- | ---: | --- |
| One | 1500 | first \\| with a bar |
| Two | 1501 | **second** |

1. First
2. Second
   - Inside

![A drawn map](https://images.example.test/map.jpg "The route (Credit: Archive One, public domain)")

### A smaller part

Last words.[^two]

[^one]: A source, 1990, p. 4.

[^two]: Another source.
`;

describe("the editor", () => {
  it("keeps headings, quotations, tables, lists, pictures, notes and Gurmukhi exactly", () => {
    const once = again(ARTICLE);
    expect(again(once)).toBe(once);
    for (const part of ["## The first part", "### A smaller part", "**bold**", "https://example.test/a", "ਪਹਿਲੀ ਸਤਰ ਨਮੂਨਾ ॥", "ਦੂਜੀ ਸਤਰ ਨਮੂਨਾ ॥੧॥", "first \\| with a bar", "A source, 1990, p. 4.", "The route (Credit: Archive One, public domain)"]) expect(once).toContain(part);
    expect(once.match(/[\u0A00-\u0A7F\u0964\u0965]+/g)).toEqual(ARTICLE.match(/[\u0A00-\u0A7F\u0964\u0965]+/g));
    expect(html(once)).toBe(html(ARTICLE));
  });
  it("numbers notes in reading order and keeps each with its text", () => {
    const text = again("Second[^b] then first[^a].\n\n[^a]: Note A\n\n[^b]: Note B\n");
    expect(text).toMatch(/Second\[\^1\] then first\[\^2\]/);
    expect(text).toMatch(/\[\^1\]: Note B[\s\S]*\[\^2\]: Note A/);
  });
  it("treats characters typed by a writer as text, not as commands", () => {
    for (const typed of ["1. not a list", "# not a heading", "- not a list", "+ not a list", "> not a quote", "2) not a list", "3.", "+", "---", "| a | b |", "[^1] not a note", "a_b_c and `ticks`", "https://example.test/a_b_c", "Ang 12. ਨਮੂਨਾ ॥", "5 < 6 & 7 > 2", "a * b * c", "<b>not html</b>", "[x](y)"]) {
      const doc = fromMarkdown("");
      const paragraph = doc.type.schema.nodes.paragraph.create(null, doc.type.schema.text(typed));
      const saved = toMarkdown(doc.type.create(null, [paragraph]));
      expect(fromMarkdown(saved).textContent).toBe(typed);
      expect(fromMarkdown(saved).firstChild!.type.name).toBe("paragraph");
    }
  });
  it("reads a pasted passage with its structure", () => {
    expect(sliceOf("## Heading\n\n- one\n- two").content.childCount).toBe(2);
  });
});

describe("the reader", () => {
  it("shows every kind of content", () => {
    const out = html(ARTICLE);
    for (const part of [/<h2[^>]*>The first part/, /<h3[^>]*>A smaller part/, /<blockquote/, /<table/, /<ol/, /<ul/, /<figure/, /Archive One, public domain/, /alt="A drawn map"/, /lang="pa"/, /<sup/]) expect(out).toMatch(part);
  });
  it("starts at the second heading level, because the title is the first", () => {
    expect(html("# Part\n\n## Inside\n\ntext")).toMatch(/<h2[^>]*>Part<\/h2>[\s\S]*<h3[^>]*>Inside/);
  });
  it("never runs code or loads unsafe addresses", () => {
    const out = html("<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1)) [b](data:text/html,x) ![c](javascript:alert(1)) ![d](http://plain.example.test/x.jpg)");
    expect(out).not.toMatch(/<script|<img|href="(?:javascript|data)/i);
    expect(out).toContain("&lt;script&gt;");
  });
  it("lists the headings, and counts the words", () => {
    expect(headingsOf(parseMarkdown(ARTICLE).tokens).map((h) => h.text)).toEqual(["The first part", "A smaller part"]);
    expect(html(ARTICLE, true)).not.toContain("In this article");
    expect(html("## One\n\n## Two\n\n## Three\n\n## Four\n\ntext", true)).toContain("In this article");
    expect(countWords("One two ਤਿੰਨ **four**")).toBe(4);
  });
});
