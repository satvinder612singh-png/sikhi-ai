"""Second step for the empire map: one steady colour for each power, and who held Lahore. See README.md."""
import json, sys, collections, math
F = json.load(open(sys.argv[1]))["features"]; out = sys.argv[2]
# Colours that many atlases already give to a power. The rest are shared out so that neighbours differ.
FIXED = {"Mughal Empire":"#6cbd7e","Delhi Sultanate":"#ffdd87","Sur Empire":"#bccf57","Timurid Empire":"#8ccfc9","Safavid Dynasty":"#d09cc4","Afsharid Iran":"#a98bd0","Ottoman Empire":"#e0706a",
 "British Empire":"#f2a0ad","Kingdom of England":"#f2a0ad","Commonwealth of England":"#f2a0ad","Kingdom of France":"#94a0da","Spanish Empire":"#ffd358","Portuguese Empire":"#3f9f78","Kingdom of Portugal":"#3f9f78","Dutch Republic":"#ff9447",
 "Holy Roman Empire":"#a8d5a9","Grand Principality of Moscow":"#b9cc8a","Tsardom of Russia":"#b9cc8a","Russian Empire":"#b9cc8a","Ming Dynasty":"#ffe08a","Qing Dynasty":"#f3d250","Byzantine Empire":"#a48acb",
 "Sikh Confederacy":"#f58a1f","Sikh Empire":"#f58a1f","Maratha Empire":"#d9713c","Maratha Confederacy":"#d9713c","Durrani Empire":"#c9a27a","Vijayanagara Empire":"#e58b7b","Habsburg Monarchy":"#d9bc94"}
FREE = ["#a8d5a9","#ffaa5e","#b5aed0","#ffdd87","#f2b5c0","#8ccfc9","#d9bc94","#c6cc7a","#d8a6cf","#f4937a","#86c99a","#cdb4e0"]
names = sorted({f["properties"]["n"] for f in F}); cells = collections.defaultdict(list); area = collections.Counter()
for i, f in enumerate(F):
    p, g = f["properties"], f["geometry"]; area[p["n"]] = max(area[p["n"]], p.get("k", 0)); seen = set()
    for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
        for r in poly:
            for (x1, y1), (x2, y2) in zip([q[:2] for q in r], [q[:2] for q in r[1:]]):
                n = max(1, int(max(abs(x2 - x1), abs(y2 - y1)) / 0.4))
                for t in range(n): seen.add((round((x1 + (x2 - x1) * t / n) * 2), round((y1 + (y2 - y1) * t / n) * 2)))
    for c in seen: cells[c].append((p["n"], p["a"], p["b"]))
near = collections.defaultdict(set)
for l in cells.values():
    for i, (n, a, b) in enumerate(l):
        for m, c, d in l[:i]:
            # neighbours in the same years, and also the power that comes next in the same place
            if m != n and a <= d + 1 and c <= b + 1: near[n].add(m); near[m].add(n)
rgb = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]; far = lambda a, b: math.dist(rgb(a), rgb(b)); col = {n: FIXED[n] for n in names if n in FIXED}
for n in sorted((n for n in names if n not in col), key=lambda n: -area[n]): used = [col[m] for m in near[n] if m in col]; col[n] = max(FREE, key=lambda c: (min([min(far(c, u), 70) for u in used] or [70]), -sum(v == c for v in col.values())))
bad = [(n, m) for n in names for m in near[n] if n < m and far(col[n], col[m]) < 34]
span = {n: [min(f["properties"]["a"] for f in F if f["properties"]["n"] == n), max(f["properties"]["b"] for f in F if f["properties"]["n"] == n)] for n in names}; wiki = {}
for f in F: wiki.setdefault(f["properties"]["n"], f["properties"].get("w", ""))
def inside(g, x, y):
    for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
        c = False
        for r in p:
            for q, z in zip(r, r[1:]):
                if (q[1] > y) != (z[1] > y) and x < (z[0] - q[0]) * (y - q[1]) / (z[1] - q[1]) + q[0]: c = not c
        if c: return True
lahore = []
for a, b, n in sorted((f["properties"]["a"], f["properties"]["b"], f["properties"]["n"]) for f in F if inside(f["geometry"], 74.34, 31.55)):
    if lahore and lahore[-1][2] == n and a <= lahore[-1][1] + 1: lahore[-1][1] = max(b, lahore[-1][1])
    else: lahore.append([a, b, n])
json.dump({"names": {n: [col[n], *span[n], wiki[n]] for n in names}, "lahore": lahore}, open(out, "w"), ensure_ascii=False, separators=(",", ":")); print(len(names), "names;", len(bad), "neighbours too alike", bad[:20]); print(lahore); print("fixed but absent", [n for n in FIXED if n not in names])
