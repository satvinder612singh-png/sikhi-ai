# Founder Admin

One place to write, publish and manage the site: `/admin`, and the editing bar at the bottom of every public page.

## What is where

| To do this | Go to |
| --- | --- |
| Write, publish, take down, archive or restore an article | Admin, Articles |
| Read any research file, or turn it into an article | Admin, Research files |
| Change words, pictures, links, sections or their order | The page itself, “Edit this page” |
| Menu, footer, banner, own pages, colours, page history, backup | Admin, Pages and menu (also under Settings while editing a page) |
| Timeline, places, sources, archives, women of Sikh history, exhibitions, Khoji entries, article categories | The entry on the page, or Admin, Collections |
| Library records | Admin, Library catalogue |
| Quiz questions, flashcards, lessons | Admin, Learning questions |
| Members, roles, applications, reports, activity log | Admin, People and Records |

## How it is stored

| Data | Where | Who can read it |
| --- | --- | --- |
| Working copies of articles and their history | `founder_articles/{id}` and `versions` | Founder, through `/api/founder/*` |
| Public articles | `articles/{id}`: only the part meant for readers | Everyone, once published |
| Research files | `khoji_items`, `khoji_texts` | Founder |
| Page words, pictures, sections, menu, collections | `site_settings/visual_cms`, `visual_cms_draft` and `revisions` | Published state: everyone. Draft: Founder, page editors and sevadars. History: Founder and page editors |
| Library records and what they replaced | `puratan_library/{id}` and `versions` | Approved records: everyone. History: Founder |

No new database rules are needed. Browsers cannot write any of these directly, and the rules refuse to read every private collection above.

## Who may do what

- `/api/founder/*` checks a fresh sign-in token, a verified email on the Founder list, and that the account is not signed out elsewhere. Cookies alone are refused.
- Page editors may change words and pictures and save drafts. Only the Founder changes collections, articles, research and library records.
- Every publication, take-down and library change is written to the activity log.

## Publishing

Before publishing, the server lists what is missing, what needs a decision and what is good to know. A decision (an open serious correction, a held file, unverified research, research notes left in the text) needs a written reason and a confirmation. The reason, the checks and the label are kept with that version and in the activity log.

Readers see “Not yet verified” or “Sources checked by the editor”. Nothing sets “Independently reviewed” except a review by someone else, and it is dropped when the text changes. “Sources checked” is refused while a serious correction is open.

Excerpts and references: only the chosen part is written to the public record. The full text never leaves the private copy.

## What is not edited on the page

Gurbani and its word study, members’ own words and profiles, answers written by the assistant, and labels inside drawings. A changed word applies wherever the original wording appears on that page. If the site’s own wording changes later, the new wording is shown and the old change is not used.

## Checks

- `npm test`: access, saving, publishing rules, history, collections, library records, text round trips.
- `tests/founder-admin-e2e/run.cjs`: the whole journey in a browser against the Firebase emulators, with synthetic data. The header of the file says how to run it.
