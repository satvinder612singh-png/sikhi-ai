# The empire map

The borders come from **Cliopatria**, part of the Seshat Global History Databank (https://github.com/Seshat-Global-History-Databank/cliopatria, commit 04b4e06). The licence is CC BY 4.0. The site names the source on every map.

What we changed: only the years 1398 to 1850 are used, positions are rounded to about one kilometre, and the whole is drawn where the data has a whole and its parts. In three cases the holder changes in another year than in Cliopatria, because LearnSikhi's own published research dates it (see `FIXES` in `prepare.py`): Babur's victory at Panipat in 1526 instead of 1529, and Sher Shah's rule in Punjab from 1541 instead of 1547. No border was drawn by us.

Colours: a few powers have the colour that many atlases give them (British pink, for example). There is no official list. All others are shared out so that neighbours differ.

`bash scripts/ops/realms/build.sh cliopatria.geojson path/to/mapshaper-xl` writes `public/khoji-map/realms`.
