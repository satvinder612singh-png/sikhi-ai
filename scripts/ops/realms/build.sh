#!/bin/bash
# bash scripts/ops/realms/build.sh cliopatria.geojson path/to/mapshaper-xl
set -e; H=$(cd "$(dirname "$0")" && pwd); O=$H/../../../public/khoji-map/realms; T=$(mktemp -d); mkdir -p "$O"
python3 "$H/prepare.py" "$1" "$T/all.json"; python3 "$H/index.py" "$T/all.json" "$O/index.json"
for a in $(seq 1400 25 1825); do b=$((a+24)); lo=$a; [ $a = 1400 ] && lo=1398; [ $a = 1825 ] && b=1850
  "$2" "$T/all.json" -filter "a<=$b && b>=$lo" -filter-fields n,a,b -o "$O/$a.json" format=topojson quantization=36000 2>/dev/null; done; rm -rf "$T"
