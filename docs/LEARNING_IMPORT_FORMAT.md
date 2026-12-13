# LearnSikhi educational content import format

For anyone (human or AI assistant) preparing content for the Founder's bulk importer. Import is a dry run first, nothing goes live on import, and every item is reviewed by a named person before learners see it.

## Hard rules
1. **Never write or translate Gurbani, Teeka or scripture yourself.** Do not paraphrase a verse inside a question or explanation. If an item needs a verse, copy it exactly from a licensed, authoritative text source into `gurbaniQuotes` with the Ang number, the source name and URL, and the licence. A person will verify it before approval.
2. **Every item needs at least one https source** with title, url, accessed date (YYYY-MM-DD) and a plain-words `supports` line saying exactly what the source backs.
3. **Do not invent** dates, quotations, names or references. Where sources disagree (for example 1704 vs 1706), keep the claim out of the question or record both in `perspectives`.
4. Ordinary Punjabi/Gurmukhi teaching text (letters, vocabulary, grammar, explanations) is fine inline. Text that reads like a verse (verse-end marks, Rahao, Mahala headings) is rejected unless it is declared as a quotation.
5. Whatever the file says, imports are saved as `unverified` and unpublished. Approval fields in the file are ignored.
6. Existing ids are never overwritten. Max 500 items per file, 2 MB.

## JSON (preferred)
A file with `items` and optional `pathways` (a bare array of items also works).

```json
{
  "items": [
    {
      "id": "quiz-example-one",
      "kind": "quiz",
      "category": "Gurmukhi",
      "difficulty": "beginner",
      "language": "en",
      "question": "How many letters are in the Gurmukhi alphabet known as the Painti?",
      "options": ["30", "35", "41"],
      "correctIndex": 1,
      "explanation": "…"
    }
  ],
  "pathways": [
    { "id": "intro-gurmukhi", "title": "Starting Gurmukhi", "description": "Short intro", "language": "en", "difficulty": "beginner", "steps": ["quiz-example-one"] }
  ]
}
```
(Each item also needs `sources`, `verification: {"status":"unverified"}` and `published: false`; see below. The example is shortened.)

### Fields
| Field | Notes |
|---|---|
| `id` | 4-64 chars, lowercase letters, digits, dashes, starts with a letter. Unique. |
| `kind` | `quiz`, `flashcard`, `lesson`, `daily`, `faq`, `timeline` |
| `category`, `difficulty`, `language` | difficulty: `beginner` / `intermediate` / `advanced`; language: `en` or `pa` |
| quiz / daily | `question`, `options` (2-6, distinct), `correctIndex` (0-based), `explanation` |
| flashcard | `front`, `back` |
| lesson / faq / timeline | `title`, `body` (plain text; blank line separates paragraphs) |
| `sources` | list of `{title, url (https), accessed, supports}` |
| `gurbaniQuotes` | list of `{text, reference, ang, sourceTitle, sourceUrl, licence}`; leave `verifiedBy`/`verifiedAt` out |
| `perspectives` | optional list of `{view, source}` where sources differ |
| `publishAt` | optional ISO date-time to go live after approval |
| `verification` | `{"status":"unverified","notes":"anything the reviewer should check"}` |
| `published` | always `false` |

### Pathways
`id`, `title`, `description`, `language`, `difficulty`, `steps` (ordered item ids that exist in the library or in the same file). A pathway shows to learners only when the Founder publishes it and every step is live.

## CSV
Header row required; columns in any order; unknown columns ignored; UTF-8. One source per `sourceN_` group (up to 3), one quotation per row.

```
id,kind,category,difficulty,language,question,option1,option2,option3,option4,option5,option6,correctIndex,front,back,title,body,explanation,source1_title,source1_url,source1_accessed,source1_supports,source2_title,source2_url,source2_accessed,source2_supports,source3_title,source3_url,source3_accessed,source3_supports,quote_text,quote_reference,quote_ang,quote_source_title,quote_source_url,quote_licence,publishAt,notes
```
Quote any field containing commas or line breaks with double quotes; double a quote to escape it. CSV cannot express pathways or perspectives; use JSON for those.

## What the importer reports
Per-row errors (with row number and id), skipped ids that already exist, near-duplicate wording between rows, and pathway steps that do not exist. Fix and re-import; valid rows are saved, invalid rows are not.
