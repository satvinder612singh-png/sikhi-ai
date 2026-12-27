# Khoji private preview

This is your private copy of Khoji, with all the research in it. It runs on this computer only. Nothing in it is published, and it is not connected to the live website.

## Open it

1. Right-click the ZIP file and choose **Extract All**. Do not open the files from inside the ZIP.
2. Open the new folder and double-click **START-KHOJI-PREVIEW**.
3. If Windows asks whether to run it, choose **Run** (or **More info**, then **Run anyway**). Windows asks this about any new file that did not come from a shop.
4. Your browser opens Khoji by itself. The first start can take a minute.

If the browser asks for a key later, double-click START-KHOJI-PREVIEW again. The browser stays signed in for 12 hours.

## Close it

Double-click **STOP-KHOJI-PREVIEW**. Closing the browser alone leaves Khoji running quietly; that does no harm.

## What it needs

Node.js 20.9 or newer, a free program from https://nodejs.org (choose LTS). It is already installed on this computer; START tells you if the version is too old. There is nothing else to install, and Khoji itself works without the internet. Links to sources need it.

## The pages

| Page | What it is for |
|---|---|
| Knowledge Map | People, places, events, Gurbani references and sources, and how they connect |
| World Atlas | Places and world events, with traditional and disputed places marked apart |
| Parallel History | Nine regions side by side, 1469 to 1539 |
| Library | Every chapter, with reading levels, references and evidence |
| Editorial Studio | The 111 corrections, what was merged, new research, claims and the list to verify |
| Design Studio | Colours, type, the map and the atlas, with a live preview |

## Your work is saved in this folder

- `research\editorial-state.json` holds your decisions on corrections and claims.
- `research\design-state.json` holds your designs.
- `research\checkpoints` holds the state before each import.
- `research\raw` holds the original research files. Khoji never changes the words in them.

If you get a newer copy of this folder, close Khoji and copy the first two files into its `research` folder to keep your work.

## Keep it private

This folder holds unpublished research and the key that opens it (`private\key.txt`). Do not share the folder, put it on a public drive or upload it anywhere public.

## If something goes wrong

- **"Some files are missing"**: extract the whole ZIP first, then start from the new folder.
- **Nothing opens**: double-click START-KHOJI-PREVIEW again. It opens the browser once more.
- **It still does not start**: send Claude the file `private\server.log`.
