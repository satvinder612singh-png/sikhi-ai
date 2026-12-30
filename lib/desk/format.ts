/** The agreed form of a research package, so that Claude, ChatGPT, Gemini or a person can all make one that the desk understands. */
export const GUIDE = `# LearnSikhi research package, version 1

A package is one ZIP file. My Research Desk reads it, skips what it already has, and keeps everything private.

## What is in the ZIP

- manifest.json (this name exactly, at the top of the ZIP)
- records/ with one Markdown file (.md) for each text
- files/ with original documents, if there are any (PDF, Word, pictures, CSV, JSON; up to 25 MB each)

## manifest.json

{
  "format": "learnsikhi-research",
  "version": 1,
  "name": "Guru Ram Das Ji, Batch 01",
  "by": "Claude",
  "records": [
    {
      "id": "F014-B01",
      "kind": "chapter",
      "title": "Lahore and Chuna Mandi before 1534",
      "guru": "guru-ram-das",
      "batch": "01",
      "state": "draft",
      "subject": "Early life",
      "years": [1500, 1534],
      "source": "Main sources of this record",
      "file": "records/F014-B01.md"
    },
    {
      "id": "F014-B01-C01",
      "kind": "claim",
      "title": "Short sentence that says the claim",
      "guru": "guru-ram-das",
      "batch": "01",
      "facts": [["Source", "Book, page"], ["Evidence", "Later tradition"], ["Limits", "What is not known"]]
    }
  ]
}

## Rules for every record

- id: the permanent number. Letters, digits, dots, dashes. It is never used again for something else, and it never changes. The same id in a later package means a new version of the same record.
- Pattern: F + foundation (two digits) + Guru (one digit) + "-B" + batch. The tenth Guru is F0110. For example F013 is Guru Amar Das Ji and F014 is Guru Ram Das Ji. Add -C01 for a claim, -P01 person, -L01 place, -E01 event, -S01 sakhi, -G01 Gurbani reference, -Q01 open question, -SR01 source, -V01 picture or map, -AP01 paper.
- kind: chapter, document, paper, claim, person, place, event, world, sakhi, gurbani, question, debate, picture, source, register, data or note.
- guru: guru-nanak, guru-angad, guru-amar-das, guru-ram-das, guru-arjan, guru-hargobind, guru-har-rai, guru-har-krishan, guru-tegh-bahadur, guru-gobind-singh or general.
- state: draft, progress, completed or verify. A package can never say approved or published. If it does, the desk marks the record "Needs checking".
- file: the path of its Markdown text in the ZIP. Short records can use "text" instead. A record may have only "facts".
- facts: a list of pairs, [label, words].
- years: one year, or the first and the last year. Leave it out when it is not known.
- older (optional): earlier versions, as [{ "file": "older/x.md", "at": "2026-12-01", "say": "Before the audit" }].
- original (optional): { "path": "files/x.pdf", "name": "x.pdf" }.

## What the desk does

- The same record twice: nothing happens.
- New words for a record: a new version. The old one stays.
- New words for a record that you changed yourself: the desk asks you which to keep.
- A record that is not in the package: it is left alone. Nothing is ever deleted.
`;
export const PROMPT = `Please prepare the research from this conversation as a LearnSikhi research package that I can upload to My Research Desk.

Make one ZIP file. If you cannot make a ZIP file, give me manifest.json with the words of every record inside it ("text" instead of "file").

Follow these rules exactly:

1. manifest.json is at the top of the ZIP. It starts with "format": "learnsikhi-research" and "version": 1, then "name", "by" (your name) and "records".
2. Every record has: "id", "kind", "title", "guru", "batch", "state" and either "file" (a Markdown file in records/), "text" or "facts" (a list of [label, words] pairs). Add "subject", "years" and "source" where they are known.
3. Keep every permanent number that we already used. Never give an old number to something new. New numbers follow the pattern F014-B01 for a chapter, then -C01 claim, -P01 person, -L01 place, -E01 event, -S01 sakhi, -G01 Gurbani reference, -Q01 open question, -SR01 source.
4. kind is one of: chapter, document, paper, claim, person, place, event, world, sakhi, gurbani, question, debate, picture, source, register, data, note.
5. guru is one of: guru-nanak, guru-angad, guru-amar-das, guru-ram-das, guru-arjan, guru-hargobind, guru-har-rai, guru-har-krishan, guru-tegh-bahadur, guru-gobind-singh, general.
6. state is only draft, progress, completed or verify. Never write approved or published. Only I can do that.
7. Put in only the records that are new or changed. Do not repeat the whole archive.
8. Give the full text of each chapter. Do not shorten it and do not replace it with a summary.
9. Never invent a source, quotation, date, page number, manuscript, number or position on the map. Where something is not known, leave the field out and add a "question" record.
10. Never write Gurbani from memory. Give only the Ang and the name of the Bani, and mark the record "verify".
11. Keep established evidence, tradition and later interpretation apart, and keep every disagreement between the sources.
12. At the end, tell me how many records there are of each kind, and what is still missing.

This package is for: [write the Guru and the batch here].
`;
