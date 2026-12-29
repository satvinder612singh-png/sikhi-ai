# The empire map

The Atlas, World history and the small map beside a chapter colour the land by who held it in one year (1398 to 1850).

- **Borders:** Cliopatria, Seshat Global History Databank, CC BY 4.0. The credit must stay on the map. Built with `scripts/ops/realms/build.sh`.
- **Three changed dates:** listed in `FIXES` in `scripts/ops/realms/prepare.py`, and told to readers under “About the colours and borders”.
- **Colours:** chosen for this site, as no worldwide list exists. One power has one colour in every year.
- **Emblems:** `lib/khoji-map/emblems.ts`. Each entry says what the sign is and whether a source was read (`read`). A power with no checked sign has none. No emblem is drawn for the Sikh Confederacy or the Sikh Empire until the Founder chooses one.
- **Cream land:** the source names no state there. It does not mean that nobody ruled.

## One map, dots and reading

- World history has no page of its own. Its cards stand below the Atlas and follow the year of the map. Old addresses (`?view=world`) open the same year.
- The coloured land is drawn on sheets larger than the view (`components/khoji/one/sheets.ts`), so moving the map only moves a picture.
- Crowded places are grouped (`lib/khoji-map/groups.ts`). A group keeps the true position of its busiest place.
- `components/khoji/one/story-desk.tsx` opens one record to read. Its passages are the chapters' own words, found by `tells()` in `lib/khoji-one/store.ts`. Order goes by date alone, and the page says so.
- The graph is on the main page only (`components/discover/dot-graph.tsx`). It opens with one Guru, grows as dots are pressed, and a dot that was dragged stays in its place.
