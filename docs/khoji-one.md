# Khoji: one set of records

Khoji shows the published research as one network. The graph, atlas, timeline, world history, library, search and each Guru's workspace all read the same records. Nothing is copied into a second database.

## Where it comes from
- `data/khoji-public/dataset.json`: the published research on Guru Nanak Dev Ji.
- `data/gurus-public/edition.json`: the published drafts on Guru Angad Dev Ji and Guru Amar Das Ji, with the birth date debate.
- Firestore `khoji_one`, `khoji_one_added`, `khoji_one_log`: the Founder's changes only. No browser can read these collections; the server applies them.

`lib/khoji-one/build.ts` joins them when the page is asked for. The two files are never written to. An old number of a joined record still leads to it.

## What the audit found
- The same places and people were written separately for each Guru. 98 groups of records are now joined. The list is below.
- The maps, timelines and Guru pages did not know about each other, and the search did not reach the research. They now share one selection, kept in the page address.
- 22 pairs look alike but are different, and are kept apart on purpose (`APART` in `curated.ts`).
- Pairs that cannot be settled from the records wait on the Founder's desk under "To decide". Nothing is joined automatically.
- 29 places have no position in the research. They are listed, and not drawn on the map.
- Seven Gurus have no research of their own yet, and say so.

## Rules the code keeps
- Closed until the Founder opens it: pages and data answer 404 to everyone else, are never cached and are never indexed.
- Private and hidden records are removed on the server, before anything is sent, with every number they were joined from.
- Gurbani cannot be added, changed or imported here.
- An imported record is private, and its links are marked as proposed.
- Two world events in the same years are shown as "same years only" unless a source documents a link.
- Every change is logged and can be undone.

## Records joined
- Sri Guru Nanak Dev Ji: guru-nanak, F012-B01-P13, F013-B01-P03
- Sri Guru Angad Dev Ji: guru-angad, F012-B02-P01, F013-B04-P02
- Sri Guru Amar Das Ji: guru-amar-das, F012-B05-P04
- Sri Guru Ram Das Ji: guru-ram-das, F013-B11-P02, F013-B14-P01
- Sri Guru Granth Sahib Ji: guru-granth-sahib, work-sri-guru-granth-sahib, F013-SRC-sggs
- Mata Khivi Ji: pers-mata-khivi, F012-B05-P02, F012-B02-P06, F013-B04-P03, F013-B08-P01, F013-B09-P02
- Bhai Gurdas Ji: pers-bhai-gurdas, F013-B02-P08, F013-B02-P09
- Mata Sulakhni Ji: mata-sulakhni, F012-B04-P01
- Baba Sri Chand Ji: baba-sri-chand, F012-B04-P02
- Baba Lakhmi Das Ji: baba-lakhmi-das, F012-B04-P03
- Daulat Khan Lodi: daulat-khan-lodi, F012-B01-P06
- Babur: person-babur, F012-B01-P10
- Sheikh Ibrahim (Farid Sani): person-sheikh-ibrahim, F012-B01-P14
- Baba Farid (Fariduddin Ganjshakar): person-sheikh-farid, F013-B07-P03
- Bibi Amro Ji: F013-B04-P01, F012-B02-P12
- Baba Buddha Ji: F013-B05-P01, F013-B06-P05, F012-B05-P01, F012-B04-P04
- Bahlul Lodi: F013-B01-P01, F012-B01-P01
- Satta and Balwand: F013-B05-P03, F013-B08-P02, F012-B04-P08
- Dasu: F013-B05-P05, F012-B02-P10
- Datu: F013-B05-P06, F013-B06-P02, F012-B02-P11
- Goinda: F013-B06-P01, F013-B06-P06
- Paro Julka: F013-B10-P03, F013-B10-P14, F012-B05-P08
- Jasu (Jaso): F013-B04-P04, F012-B02-P14
- Baba Mohan: F013-B02-P04, F013-B02-P10, F013-B07-P02, F013-B14-P04
- Baba Mohri: F013-B02-P05, F013-B02-P11, F013-B14-P03
- Bibi Bhani: F013-B02-P07, F013-B09-P01
- Sawan Mal: F013-B06-P03, F013-B10-P01
- Allah Yar: F013-B10-P02, F013-B11-P03
- Bhikha: F013-B03-P03, F013-B13-P01
- Sundar: F013-B13-P02, F013-B14-P02
- Sahansar Ram: F013-B07-P01, F013-B07-P06
- Bhai Dhinga Ji (Nai / Barber): F012-B05-P05, F012-B04-P06
- Bhai Jodha Ji: F012-B05-P07, F012-B03-P01
- Nankana Sahib (Talwandi): loc-nankana, F012-B01-L09
- Sultanpur Lodhi: loc-sultanpur, F013-B10-L02
- Goindwal Sahib: loc-goindwal, F013-B01-L05, F013-B06-L01, F013-B07-L02, F013-B08-L01, F013-B11-L03, F013-B12-L01, F013-B14-L01, F012-B05-L02
- Khadur Sahib: place-khadur-sahib, F013-B01-L04, F013-B04-L02, F013-B05-L01, F012-B05-L01, F012-B02-L03
- Lahore: loc-lahore, F013-B01-L02, F013-B12-L02, F012-B01-L01
- Amritsar: loc-amritsar, F013-B06-L08, gurd-harmandir-sahib
- Anandpur Sahib: loc-anandpur, gurd-anandpur-sahib
- Damdama Sahib (Talwandi Sabo): loc-damdama, gurd-damdama-sahib
- Hazur Sahib, Nanded: loc-nanded, gurd-hazur-sahib
- Batala: batala, F013-B06-L06
- Sirhind: loc-sirhind, F013-B01-L03, F013-B12-L03, F012-B01-L03
- Multan: udasi-multan, F013-B15-L05, F012-B01-L02
- Kabul: place-kabul, F013-B15-L04, F012-B01-L06
- Panipat: place-panipat, F013-B15-L01
- Uch Sharif: place-uch-sharif, F012-B01-L11
- Matte di Sarai (Sarai Naga): place-sarai-naga, F012-B01-L08, F012-B02-L01
- Kartarpur Sahib: loc-kartarpur-ravi, F012-B02-L07
- Basarke Gillan: F013-B01-L01, F013-B02-L01, F013-B04-L01, F012-B02-L05
- Agra: F013-B15-L02, F012-B01-L05
- Dalla: F013-B10-L01, F012-B05-L08
- Haripur (Guler): F013-B06-L04, F013-B09-L01
- Haridwar: udasi-haridwar, F013-B03-L01
- Kurukshetra: udasi-kurukshetra, F013-B11-L01
- Prakash of Sri Guru Nanak Dev Ji: hist-1469-prakash, world-ev-h05g-w001, F013-B01-T05, F012-B01-T04
- Birth at Basarke (Vaisakh sudi 14, 1536): F013-B02-T01, F013-B01-T06, F013-B15-T01
- Birth of Bhai Lehna Ji (Vaisakh vadi 1, 1561 BK; proleptic Gregorian 10 April 1504; variant traditions cite…: F012-B02-T02, F012-B01-T16, F013-B15-T11
- Birth of Jetha: F013-B14-T01, F013-B02-T04, F013-B15-T23
- Marriage to Mansa Devi of Sankhatra: F013-B02-T02, F013-B15-T10
- Marriage with Bibi Bhani: F013-B14-T02, F013-B02-T05, F013-B15-T33
- Jyoti Jot of Guru Nanak Dev Ji (September 1539): event-jyoti-jot-1539, F013-B15-T24, F012-B05-T02
- Guru Angad Dev Ji becomes Guru: F013-B04-T01, F012-B03-T06
- Battle of Chausa: event-chausa-1539, F012-B05-T01
- Battle of Kannauj: event-kannauj-1540, F012-B05-T04
- Humayun at Lahore after defeat by Sher Shah: F013-B04-T03, F012-B05-T05
- Amar Das Ji hears Gurbani from Bibi Amro Ji and goes to Khadur: F013-B04-T02, F013-B15-T26
- Death of Sher Shah; Islam Shah follows: F013-B05-T02, F012-B05-T08
- Passing of Guru Angad Dev Ji; Guru Amar Das Ji is Guru: F013-B05-T03, F012-B05-T11, F013-B15-T30
- Settlement at Goindwal begins, by common modern dating: F013-B06-T01, F012-B05-T09
- Guru Amar Das Ji passes away: F013-B14-T04, F013-B15-T44
- Journey to Kurukshetra and the Ganges: F013-B11-T04, F013-B15-T32
- Akbar at Pakpattan, Dipalpur and Lahore: F013-B11-T03, F013-B15-T41
- Akbar at Lahore after Hakim's attack: F013-B11-T02, F013-B15-T39
- Compilation & Installation of Adi Granth (1604): event-adi-granth-1604, hist-1604-adi-granth, F013-B07-T04
- Vaisakhi 1699 — Creation of the Khalsa: event-khalsa-1699, hist-1699-khalsa
- Battle of Khidrane Di Dhab (Muktsar, 1705): event-muktsar-1705, hist-1705-muktsar
- Eternal Guruship of Sri Guru Granth Sahib Ji (1708): event-nanded-1708, hist-1708-granth-guruship
- Settlement of Kartarpur (Ravi Bank): event-kartarpur-1521, hist-1521-kartarpur
- Timur crosses Punjab and attacks Delhi: F013-B01-T01, F012-B01-T01
- Bahlul Lodi becomes Sultan of Delhi: F013-B01-T04, F012-B01-T02
- End of the Sharqi sultanate of Jaunpur: F013-B01-T07, F012-B01-T05
- Sikandar Lodi Becomes Sultan of Delhi: world-ev-h05g-w014, F012-B01-T07
- Alauddin Husain Shah Founds Husain Shahi Dynasty in Bengal: world-ev-h05g-w018, F012-B01-T09
- Vasco da Gama Arrives at Calicut (Kozhikode): world-ev-h05g-w020, F012-B01-T10, F013-B15-T08
- Shah Ismail I Founds the Safavid Empire: world-ev-h05g-w024, F013-B15-T09
- Krishnadevaraya Ascends Vijayanagara Throne: world-ev-h05g-w028, F013-B15-T13
- Bartolomeu Dias Rounds the Cape of Good Hope: world-ev-h05g-w013, F013-B15-T05
- Columbus Reaches the Caribbean: world-ev-h05g-w016, F013-B15-T06, F012-B01-T08
- Askia Muhammad I Establishes Askia Dynasty in Songhai: world-ev-h05g-w017, F013-B15-T07
- Babur Captures Kabul: world-ev-h05g-w025, F012-B01-T18
- Fall of Tenochtitlan: world-ev-h05g-w037, F013-B15-T17
- Completion of Magellan–Elcano Circumnavigation & Luther's German New Testament: world-ev-h05g-w038, F013-B15-T18
- First Battle of Panipat & Founding of the Mughal Empire: world-ev-h05g-w040, F013-B15-T19
- Spanish Capture of Inca Atahualpa at Cajamarca: world-ev-h05g-w045, F013-B15-T22
- Vaaran Bhai Gurdas: work-vaaran-bhai-gurdas, F013-SRC-gurdas
- Baburnama: work-baburnama, F013-SRC-babur

## Reading, the walk and the moment (29 December 2026)

This version joins the work of the branch `khoji-motion-review` (168f557) with 5381366.

- A chapter opens in one press over the page someone is on (`chapter-desk.tsx`, `?read=`). Closing it leaves the map or graph as it was.
- Beside the text (`chapter-desk.tsx`): the chapter's places on a map that follows the paragraph being read, and any reference or name someone presses. Names are only marked when the research ties the record to the chapter. Nothing is marked in a line that holds Gurmukhi.
- Reading place, progress and bookmarks stay on the reader's own device (`lib/khoji-one/reading.ts`). They are never sent to the server.
- Related chapters are worked out from shared people, places, events and books. What few chapters share counts for more. The reason is always written out.
- Timeline is a walk (`walk.tsx`): no year control. World history is one moment (`moment.tsx`): one year on a world map. A line to Punjab is drawn only for a link that a source documents. The side by side table is at the bottom of World history.
- `dot-map.tsx` draws both small maps. A link that opens in place carries `data-still`, so the page animation leaves it alone.
