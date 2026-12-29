"""First step for the empire map: takes the years 1398 to 1850 out of Cliopatria. See README.md."""
import json, sys, re, collections, hashlib
FROM, TO = 1398, 1850
F = [f for f in json.load(open(sys.argv[1]))["features"] if f["geometry"] and f["properties"]["Type"] == "POLITY" and f["properties"]["ToYear"] >= FROM and f["properties"]["FromYear"] <= TO]
# Three changes of holder. The land is as in Cliopatria. Only the year in which it changes hands follows LearnSikhi's own published research.
FIXES = [("Delhi Sultanate", 1526, 1528, "Mughal Empire"), ("Timurid Empire", 1526, 1528, "Mughal Empire"), ("Mughal Empire", 1541, 1546, "Sur Empire")]
spans = collections.defaultdict(list); rows = []
for f in F: spans[f["properties"]["Name"]].append((f["properties"]["FromYear"], f["properties"]["ToYear"]))
for f in F:
    # Where Cliopatria has a whole and its parts, the whole is drawn.
    p = f["properties"]; over = [s for m in p["MemberOf"].split(";") if m.strip() for s in spans.get(m.strip(), [])]; name = re.sub(r"^\((.*)\)$", r"\1", p["Name"]); by = collections.defaultdict(list)
    for y in range(max(FROM, p["FromYear"]), min(TO, p["ToYear"]) + 1):
        if not any(a <= y <= b for a, b in over): by[next((t for n, a, b, t in FIXES if n == name and a <= y <= b), name)].append(y)
    for n, ys in by.items():
        a = ys[0]
        for y, z in zip(ys, ys[1:] + [None]):
            if z != y + 1: rows.append((n, a, y, f["geometry"], p)); a = z
g = collections.defaultdict(list); out = []
for r in rows: g[(r[0], hashlib.md5(json.dumps(r[3]).encode()).hexdigest())].append(r)
for l in g.values():
    cur = None
    for n, a, b, geo, p in sorted(l, key=lambda r: r[1]):
        if cur and a <= cur["properties"]["b"] + 1: cur["properties"]["b"] = max(b, cur["properties"]["b"])
        else: cur = {"type": "Feature", "geometry": geo, "properties": {"n": n, "a": a, "b": b, "k": round(p["Area"]), "w": p["Wikipedia"]}}; out.append(cur)
json.dump({"type": "FeatureCollection", "features": out}, open(sys.argv[2], "w")); print(len(F), "->", len(out))
