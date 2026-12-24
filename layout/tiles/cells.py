"""What each sky130_fd_sc_hd cell does, from its Liberty file: {kind: {"i": inputs, "o": {output: function}, "ff"/"latch": {...}, "drives": [...]}}."""
import glob, hashlib, json, re
f = next(p for p in glob.glob("/pdk/**/sky130_fd_sc_hd__tt_025C_1v80.lib", recursive=True)); src = open(f, encoding="latin-1").read(); print("LIB", f, len(src), hashlib.sha256(open(f, "rb").read()).hexdigest())
tok = re.compile(r'"(?:\\.|[^"\\])*"|/\*.*?\*/|[{};]|[^\s"{};]+', re.S); toks = [t for t in tok.findall(src) if not t.startswith("/*")]; pos = 0
def block():      # [(head, value)] or [(head, children)]
    global pos
    out, head = [], []
    while pos < len(toks):
        t = toks[pos]; pos += 1
        if t == "}": return out
        if t == "{": out.append((" ".join(head), block())); head = []
        elif t == ";": out.append((" ".join(head), None)); head = []
        else:
            head.append(t)
            # an attribute may end without a semicolon at the line's end; none of the ones read here do
    return out
tree = block(); arg = lambda h: re.findall(r'"([^"]*)"|\(\s*([\w$]+)', h)
def attr(b, name):
    for h, k in b:
        m = re.match(rf'{name}\s*:\s*"?([^"]*)"?\s*$', h)
        if m and k is None: return m.group(1).strip()
cells = {}
def names(h): return [x.strip().strip('"') for x in h[h.index("(") + 1:h.rindex(")")].split(",")]
for h, k in [x for lib in tree if lib[1] for x in lib[1]]:
    if k is None or not re.match(r"cell\s*\(", h): continue
    full = names(h)[0]; m = re.match(r"sky130_fd_sc_hd__(\w+?)(?:_(\d+))?$", full); area = float(attr(k, "area") or 0)
    kind = m.group(1); c = {"i": [], "o": {}}
    for ph, pk in k:
        if pk is None: continue
        if re.match(r"pin\s*\(", ph):
            n, d = names(ph)[0], attr(pk, "direction")
            if d == "input": c["i"].append(n)
            elif d == "output": c["o"][n] = attr(pk, "function") or attr(pk, "state_function")
        for g in ("ff", "latch"):
            if re.match(rf"{g}\s*\(", ph): c[g] = {"q": names(ph)} | {a: attr(pk, a) for a in ("clocked_on", "next_state", "enable", "data_in", "clear", "preset") if attr(pk, a)}
        if re.match(r"statetable\s*\(", ph): c["state"] = True
    gate = attr(k, "clock_gating_integrated_cell")
    if gate: c["gate"] = gate
    c["i"].sort(); old = cells.get(kind)
    if old and {a: b for a, b in old.items() if a != "drives"} != c: print("DIFFERS", full, old, c)
    cells.setdefault(kind, c | {"drives": []})["drives"].append((m.group(2) or "", round(area / 2.72, 2)))
print("KINDS", len(cells), "no function:", [k for k, c in cells.items() if not c["o"] or None in c["o"].values()])
print("SEQ", {k: {a: c.get(a) for a in ("ff", "latch", "gate") if c.get(a)} for k, c in cells.items() if "ff" in c or "latch" in c or "gate" in c})
json.dump({k: {a: b for a, b in c.items() if a != "drives"} | {"w": dict(c["drives"])} for k, c in sorted(cells.items())}, open("/workspace/out/cells.json", "w"), separators=(",", ":"))
