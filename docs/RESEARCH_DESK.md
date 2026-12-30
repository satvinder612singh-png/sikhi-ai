# My Research Desk

The Founder's private workspace at `/admin/research`. This file describes how it works. It holds no research.

## Where things are kept

| Place | What |
| --- | --- |
| `research_bytes/{sha256}` (Firestore) | The words of every version, under their own checksum. The same words are stored once and never overwritten. |
| `research_items/{id}` | The history of one record. Nothing is taken out. |
| `research_desk/live` | Points to the list that counts now, so an upload appears all at once or not at all. |
| `research_drafts`, `research_imports`, `research_answers` | Drafts kept while writing, upload reports, and answers to lists that have to be checked. |
| `research-private/files/{sha256}` (Storage) | Original documents. |
| `research-private/backup/` (Storage) | The copy the desk makes of itself about once a week, when it is opened. The last eight are kept. |

The database and storage rules name none of these places, so browsers cannot reach them. Every request goes through `founderOnly`.

## Rules in the code

- An upload can never approve, publish or delete. A record that is missing from an upload is left alone.
- The same upload twice changes nothing. An upload that stopped can be started again.
- Words the Founder changed are never replaced by an upload. The desk asks.
- New words for an approved record put it back to “Needs checking”.
- Records of kind `gurbani` have no editor. Elsewhere, a change that takes out Punjabi words has to be confirmed.
- Answers to proposed corrections are only written down. They change neither Gurbani, nor the dictionary, nor a page.
- A page is only made public in Khoji, by the Founder, with the steps that were there before.

## Package format

`lib/desk/format.ts` has the full guide (format `learnsikhi-research`, version 1) and the message to give to an assistant. Both can be copied from **Add research**. The download from **Keep it safe** is a package too, so it can be brought back into an empty desk. A test does exactly that.
