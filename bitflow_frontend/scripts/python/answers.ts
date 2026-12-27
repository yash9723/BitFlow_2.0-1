/** scripts/python/answers.ts — a right script for every task of /scripts, and wrong ones that look plausible. For scripts/scripts.check.ts and the browser tests only. */
const SLACK = `    if "slack (" in line:
        slack.append(float(line.split()[0]))`;
export const RIGHT: Record<string, string> = {
  failing: `slack = []
for line in open("setup.rpt"):
${SLACK}
print("paths", len(slack))
print("failing", sum(s < 0 for s in slack))
print(f"worst {min(slack):.3f}")
`,
  corners: `import glob

for kind in ("setup", "hold"):
    worst = None
    for path in glob.glob(f"sta/*/{kind}.rpt"):
        for line in open(path):
            if line.startswith("Endpoint:"):
                end = line.split()[1]
            elif "slack (" in line:
                slack = float(line.split()[0])
                if worst is None or slack < worst[0]:
                    worst = slack, path.split("/")[1], end
    print(kind, worst[1], worst[2], f"{worst[0]:.3f}")
`,
  where: `clock = cells = wires = 0.0
launched = False
for line in open("path.rpt"):
    if "data arrival time" in line:
        break
    word = line.split()
    edge = "^" if "^" in word else "v"
    if edge not in word:
        continue
    at = word.index(edge)
    took, time, pin = float(word[at - 2]), float(word[at - 1]), word[at + 1]
    if not launched:
        clock = time
        launched = pin.endswith("/CLK")
    elif at == 5:
        cells += took
    else:
        wires += took
print(f"clock {clock:.2f}")
print(f"cells {cells:.2f}")
print(f"wires {wires:.2f}")
`,
  steps: `import glob

runs = []
for path in glob.glob("steps/*/runtime.txt"):
    h, m, s = open(path).read().split(":")
    runs.append((int(h) * 3600 + int(m) * 60 + float(s), path.split("/")[1]))
total = sum(s for s, _ in runs)
for s, name in sorted(runs, reverse=True)[:3]:
    print(name, f"{s:.1f}", f"{100 * s / total:.0f}%")
`,
  area: `count, area = {}, {}
for line in open("stat.rpt"):
    word = line.split()
    if len(word) == 3 and word[2].startswith("sky130_fd_sc_hd__"):
        kind = word[2].removeprefix("sky130_fd_sc_hd__").rsplit("_", 1)[0]
        count[kind] = count.get(kind, 0) + int(word[0])
        area[kind] = area.get(kind, 0) + float(word[1])
total = sum(area.values())
for kind in sorted(area, key=area.get, reverse=True)[:5]:
    print(kind, count[kind], f"{100 * area[kind] / total:.0f}%")
`,
  drop: `import csv

rows = [r for r in csv.DictReader(open("voltage.csv")) if not r["Instance"].startswith(("FILLER", "TAP", "PHY_"))]
low = min(rows, key=lambda r: float(r["Voltage"]))
print(low["Instance"], low["X location"], low["Y location"], f"{(1.8 - float(low['Voltage'])) * 1000:.2f}")
`,
  compare: `import json

before, after = json.load(open("before.json")), json.load(open("after.json"))
out = []
for key, old in before.items():
    if key.startswith(("timing__setup__ws__corner:", "timing__hold__ws__corner:")):
        name = key.split("__")[1] + " " + key.split(":")[1]
        if old < 0 <= after[key]:
            out.append("fixed " + name)
        if after[key] < 0 <= old:
            out.append("broken " + name)
print("\\n".join(sorted(out)) or "no change")
`,
  wave: `name, count, seen = {}, {}, set()
for line in open("wave.vcd"):
    word = line.split()
    if line.startswith("$var") and word[2] == "1":
        name[word[3]] = word[4]
        count[word[4]] = 0
    elif line[0] in "01xz" and line[1:].strip() in name:
        code = line[1:].strip()
        if code in seen:
            count[name[code]] += 1
        seen.add(code)
for n in sorted(count, key=lambda n: (-count[n], n)):
    print(n, count[n])
`,
  fmax: `import glob

out = []
for path in glob.glob("sta/*/ws.max.rpt"):
    slack = float(open(path).read().split(":")[-1])
    for line in open(path.replace("ws.max", "clock")):
        if line.startswith("Period:"):
            period = float(line.split()[1])
    out.append((1000 / (period - slack), path.split("/")[1]))
for mhz, corner in sorted(out):
    print(corner, f"{mhz:.1f}")
`,
  blame: `from collections import Counter

count, cells = Counter(), set()
for line in open("setup.rpt"):
    word = line.split()
    if line.startswith("Startpoint:"):
        cells = set()
    for edge in "^v":
        if edge in word:
            pin = word[word.index(edge) + 1]
            if "/" in pin and not pin.startswith("clkbuf"):
                cells.add(pin.split("/")[0])
    if "slack (" in line and float(word[0]) < 0:
        count.update(cells)
for cell in sorted(count, key=lambda c: (-count[c], c))[:3]:
    print(cell, count[cell])
`,
  router: `n, before = 0, None
for line in open("routing.log"):
    if "Number of violations = " in line:
        now = int(line.split("=")[1].strip(" .\\n"))
        print(n, now, "worse" if before is not None and now > before else "")
        n, before = n + 1, now
`,
  power: `import glob

out = []
for path in glob.glob("sta/*/power.rpt"):
    use = {}
    for line in open(path):
        word = line.split()
        if len(word) == 6 and word[5].endswith("%"):
            use[word[0]] = float(word[4])
    total = use.pop("Total")
    kind = max(use, key=use.get)
    out.append((total, path.split("/")[1], kind, use[kind] / total))
for total, corner, kind, share in sorted(out, reverse=True):
    print(corner, f"{total * 1000:.2f}", kind, f"{100 * share:.0f}%")
`,
  grew: `import glob
import json

first = last = None
for path in sorted(glob.glob("steps/*/or_metrics_out.json")):
    now = json.load(open(path)).get("design__instance__count")
    if now is None:
        continue
    if first is None:
        first = now
    elif now != last:
        print(path.split("/")[1], f"{now - last:+d}")
    last = now
print(first, "to", last)
`,
  flops: `xs, ys = [], []
for line in open("chip.def"):
    word = line.split()
    if line.startswith("UNITS"):
        unit = int(word[3])
    if len(word) > 2 and word[0] == "-" and word[2].startswith("sky130_fd_sc_hd__df"):
        at = word.index("(")
        xs.append(int(word[at + 1]) / unit)
        ys.append(int(word[at + 2]) / unit)
print("count", len(xs))
print(f"x {min(xs):.2f} to {max(xs):.2f}")
print(f"y {min(ys):.2f} to {max(ys):.2f}")
`,
  fanout: `import re

count = {}
for pin, wire in re.findall(r"\\.(\\w+)\\(([^)]*)\\)", open("chip.nl.v").read()):
    wire = wire.strip().lstrip("\\\\")
    if wire and pin not in ("X", "Y", "Q"):
        count[wire] = count.get(wire, 0) + 1
for wire in sorted(count, key=lambda w: (-count[w], w))[:3]:
    print(wire, count[wire])
`,
  lost: `code, now, new, time, lost = {}, {}, {}, 0, []

def look():
    if new.get(code["clk"]) == "1" and now.get(code["clk"]) == "0":
        if now.get(code["wr_en"]) == "1" and now.get(code["full"]) == "1":
            lost.append(time // 1000)
    now.update(new)
    new.clear()

for line in open("wave.vcd"):
    word = line.split()
    if line.startswith("$var"):
        code[word[4]] = word[3]
    elif line.startswith("#"):
        look()
        time = int(line[1:])
    elif line[0] in "01xz":
        new[line[1:].strip()] = line[0]
look()
print("lost", len(lost))
for t in lost:
    print(t)
`,
  uart: `changes, time, code = [], 0, None
for line in open("wave.vcd"):
    word = line.split()
    if line.startswith("$var") and word[4] == "tx":
        code = word[3]
    elif line.startswith("#"):
        time = int(line[1:]) / 1000
    elif code and line[0] in "01x" and line[1:].strip() == code:
        changes.append((time, line[0]))

def tx(t):
    return [v for when, v in changes if when <= t][-1]

text, free = "", 0
for (_, was), (t, v) in zip(changes, changes[1:]):
    if was == "1" and v == "0" and t >= free:
        bits = [tx(t + 96 + 64 * i) for i in range(8)]
        text += chr(int("".join(reversed(bits)), 2))
        free = t + 9.5 * 64
print(text)
`,
  bugs: `import glob

seeds, passed, paths = {}, 0, glob.glob("logs/*.log")
for path in paths:
    kind = "stopped"
    for line in open(path):
        if line.startswith("PASSED"):
            kind = None
            passed += 1
            break
        if "ERROR " in line:
            kind = line.split("ERROR ")[1].split(":")[0]
            break
    if kind:
        seeds.setdefault(kind, []).append(int(path.split("_")[-1].split(".")[0]))
print("passed", passed, "of", len(paths))
for kind in sorted(seeds, key=lambda k: (-len(seeds[k]), k)):
    print(kind, len(seeds[kind]), min(seeds[kind]))
`,
  suite: `import glob

hits, every = {}, set()
for path in glob.glob("cover/*.txt"):
    seed = int(path.split("_")[-1].split(".")[0])
    hits[seed] = set()
    for line in open(path):
        name, n = line.split()
        every.add(name)
        if int(n) > 0:
            hits[seed].add(name)
seen = set()
while True:
    seed = min(hits, key=lambda s: (-len(hits[s] - seen), s))
    new = len(hits[seed] - seen)
    if new == 0:
        break
    print(f"seed_{seed}", new)
    seen |= hits[seed]
print("never", len(every - seen))
`,
  wafer: `import csv

die = {}
for row in csv.DictReader(open("wafer.csv")):
    die[int(row["x"]), int(row["y"])] = row["bin"]
xs, ys = [x for x, _ in die], [y for _, y in die]
for y in range(max(ys), min(ys) - 1, -1):
    line = ""
    for x in range(min(xs), max(xs) + 1):
        b = die.get((x, y))
        line += "." if b is None else "1" if b == "1" else "X"
    print(line)
print(f"yield {100 * sum(b == '1' for b in die.values()) / len(die):.1f}%")
`,
};
const swap = (id: string, ...pairs: [string, string][]) => pairs.reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error(`${id} has no ${a}`); return s.replace(a, b); }, RIGHT[id]);
export const WRONG: Record<string, [what: string, script: string][]> = {
  failing: [["counts the ones that meet it", swap("failing", ["s < 0", "s >= 0"])], ["compares text", swap("failing", ["float(line.split()[0])", "line.split()[0]"], ["s < 0", "s.startswith(\"-\")"], ["{min(slack):.3f}", "{float(min(slack)):.3f}"])], ["prints the worst only", "print(\"worst\", min(float(l.split()[0]) for l in open(\"setup.rpt\") if \"slack (\" in l))\n"], ["looks at violations only", swap("failing", ["\"slack (\"", "\"slack (VIOLATED\""])]],
  corners: [["one corner", swap("corners", ["sta/*/{kind}", "sta/nom_ss_100C_1v60/{kind}"])], ["compares text", swap("corners", ["slack = float(line.split()[0])", "slack = line.split()[0]"], ["{worst[0]:.3f}", "{float(worst[0]):.3f}"])], ["the best, not the worst", swap("corners", ["slack < worst[0]", "slack > worst[0]"])], ["the startpoint", swap("corners", ["Endpoint:", "Startpoint:"])]],
  where: [["counts the clock's cells as well", swap("where", ["        clock = time\n        launched = pin.endswith(\"/CLK\")\n", "        clock = time\n        launched = pin.endswith(\"/CLK\")\n        cells += took\n"])], ["cells and wires swapped", swap("where", ["at == 5", "at != 5"])], ["rounds before it adds", swap("where", ["cells += took", "cells += round(took, 1)"], ["wires += took", "wires += round(took, 1)"])], ["reads past the end", swap("where", ["        break\n", "        pass\n"], ["if edge not in word", "if len(word) < 5 or edge not in word"], ["cells += took", "cells += took * 1.05"])]],
  steps: [["sorts text", swap("steps", ["(int(h) * 3600 + int(m) * 60 + float(s), path.split(\"/\")[1])", "(float(s), path.split(\"/\")[1])"])], ["the share of the longest", swap("steps", ["total = sum(s for s, _ in runs)", "total = max(runs)[0]"])], ["the fastest three", swap("steps", ["reverse=True", "reverse=False"])]],
  area: [["keeps the sizes apart", swap("area", [".rsplit(\"_\", 1)[0]", ""])], ["cuts at the first _", swap("area", [".rsplit(\"_\", 1)[0]", "[:4]"])], ["sorts by the number of cells", swap("area", ["key=area.get", "key=count.get"])], ["the share of the cells", swap("area", ["area[kind] / total", "count[kind] / sum(count.values())"])]],
  drop: [["fillers count as well", swap("drop", ["(\"FILLER\", \"TAP\", \"PHY_\")", "(\"NOTHING\",)"])], ["forgets the edges", swap("drop", ["(\"FILLER\", \"TAP\", \"PHY_\")", "(\"FILLER\", \"TAP\")"])], ["the highest voltage", swap("drop", ["low = min", "low = max"])], ["volts, not millivolts", swap("drop", [" * 1000", ""])]],
  compare: [["every change counts", swap("compare", ["old < 0 <= after[key]", "old < after[key]"], ["after[key] < 0 <= old", "after[key] < old"])], ["forgets that nothing may have changed", swap("compare", [" or \"no change\"", ""])], ["before and after mixed up", swap("compare", ["json.load(open(\"before.json\")), json.load(open(\"after.json\"))", "json.load(open(\"after.json\")), json.load(open(\"before.json\"))"])], ["not sorted", swap("compare", ["sorted(out)", "sorted(out, reverse=True)"])]],
  wave: [["the first value counts", swap("wave", ["        if code in seen:\n            count[name[code]] += 1\n", "        count[name[code]] += 1\n"])], ["leaves equal ones as they come", swap("wave", ["(-count[n], n)", "-count[n]"])], ["codes, not names", swap("wave", ["name[word[3]] = word[4]\n        count[word[4]] = 0", "name[word[3]] = word[3]\n        count[word[3]] = 0"])], ["a # is always a time", swap("wave", ["elif line[0] in \"01xz\" and", "elif line[0] in \"01xz\" and \"#\" not in line and"])]],
  fmax: [["knows the period is 4", swap("fmax", ["period - slack", "4 - slack"])], ["the sign the wrong way round", swap("fmax", ["period - slack", "period + slack"])], ["sorts by name", swap("fmax", ["sorted(out)", "sorted(out, key=lambda o: o[1])"])], ["the fastest first", swap("fmax", ["sorted(out)", "sorted(out, reverse=True)"])]],
  blame: [["counts pins, not paths", swap("blame", ["cells = Counter(), set()", "cells = Counter(), []"], ["cells = set()\n    for", "cells = []\n    for"], ["cells.add", "cells.append"])], ["paths that are fast enough as well", swap("blame", [" and float(word[0]) < 0", ""])], ["the clock as well", swap("blame", [" and not pin.startswith(\"clkbuf\")", ""])], ["never starts a new path", swap("blame", ["        cells = set()\n", "        pass\n"])]],
  router: [["forgets to say worse", swap("router", ["\"worse\" if before is not None and now > before else \"\"", "\"\""])], ["compares with the first round", swap("router", ["n, before = n + 1, now", "n, before = n + 1, now if before is None else before"])], ["counts from 1", swap("router", ["n, before = 0, None", "n, before = 1, None"])], ["the lines in the middle of a round", swap("router", ["\"Number of violations = \" in line", "\"Completing 100%\" in line"], ["int(line.split(\"=\")[1].strip(\" .\\n\"))", "int(line.split()[3])"])]],
  power: [["the lowest first", swap("power", ["reverse=True", "reverse=False"])], ["sorts by name", swap("power", ["sorted(out, reverse=True)", "sorted(out, key=lambda o: o[1])"])], ["the total is a kind", swap("power", ["use.pop(\"Total\")", "use[\"Total\"]"])], ["internal power only", swap("power", ["float(word[4])", "float(word[1])"])], ["watts", swap("power", ["total * 1000", "total"])]],
  grew: [["against the first number", swap("grew", ["{now - last:+d}", "{now - first:+d}"])], ["no sign", swap("grew", [":+d", ":d"])], ["steps that change nothing", swap("grew", ["elif now != last", "else"])], ["forgets the last line", swap("grew", ["print(first, \"to\", last)\n", ""])], ["counts a step without the number as 0", swap("grew", [".get(\"design__instance__count\")", ".get(\"design__instance__count\", 0)"])]],
  flops: [["everything that starts with d", swap("flops", ["sky130_fd_sc_hd__df", "sky130_fd_sc_hd__d"])], ["forgets the units", swap("flops", [" / unit)\n        ys", ")\n        ys"], ["int(word[at + 2]) / unit", "int(word[at + 2])"])], ["all cells", swap("flops", ["sky130_fd_sc_hd__df", "sky130_"])], ["x and y swapped", swap("flops", ["at + 1", "at + 9"], ["at + 2", "at + 1"], ["at + 9", "at + 2"])]],
  fanout: [["outputs as well", swap("fanout", [" and pin not in (\"X\", \"Y\", \"Q\")", ""])], ["keeps the backslash and any order", swap("fanout", ["(-count[w], w)", "-count[w]"])], ["the least busy", swap("fanout", ["-count[w]", "count[w]"])]],
  lost: [["just after the clock", swap("lost", ["    if new.get(code[\"clk\"]) == \"1\" and now.get(code[\"clk\"]) == \"0\":\n", "    up = new.get(code[\"clk\"]) == \"1\" and now.get(code[\"clk\"]) == \"0\"\n    now.update(new)\n    if up:\n"])], ["both edges of the clock", swap("lost", ["new.get(code[\"clk\"]) == \"1\" and now.get(code[\"clk\"]) == \"0\"", "code[\"clk\"] in new"])], ["every time full is 1", swap("lost", ["now.get(code[\"wr_en\"]) == \"1\" and ", ""])], ["in ps", swap("lost", ["time // 1000", "time"])]],
  uart: [["the highest bit first", swap("uart", ["\"\".join(reversed(bits))", "\"\".join(bits)"])], ["every fall starts a letter", swap("uart", [" and t >= free", ""])], ["at the edge of each bit", swap("uart", ["t + 96 + 64 * i", "t + 64 * i"])], ["seven bits", swap("uart", ["range(8)", "range(7)"])], ["no pauses expected", swap("uart", ["text, free = \"\", 0\nfor (_, was), (t, v) in zip(changes, changes[1:]):\n    if was == \"1\" and v == \"0\" and t >= free:\n", "text, free = \"\", 0\nstart = [t for (_, was), (t, v) in zip(changes, changes[1:]) if was == \"1\" and v == \"0\"][0]\nfor t in range(int(start), int(changes[-1][0]), 644):\n    if tx(t + 32) == \"0\":\n"])]],
  bugs: [["the last error", swap("bugs", [".split(\":\")[0]\n            break", ".split(\":\")[0]"])], ["seeds as text", swap("bugs", ["int(path.split(\"_\")[-1].split(\".\")[0])", "path.split(\"_\")[-1].split(\".\")[0]"])], ["a log that stops is fine", swap("bugs", ["    if kind:", "    if kind == \"stopped\":\n        passed += 1\n    elif kind:"])], ["by name only", swap("bugs", ["(-len(seeds[k]), k)", "k"])]],
  suite: [["sorts once", swap("suite", ["while True:\n    seed = min(hits, key=lambda s: (-len(hits[s] - seen), s))", "for seed in sorted(hits, key=lambda s: (-len(hits[s]), s)):"], ["        break", "        continue"])], ["in the order of the seeds", swap("suite", ["while True:\n    seed = min(hits, key=lambda s: (-len(hits[s] - seen), s))", "for seed in sorted(hits):"], ["        break", "        continue"])], ["counts what was hit 0 times", swap("suite", ["int(n) > 0", "int(n) >= 0"])], ["all its hits, not the new ones", swap("suite", ["print(f\"seed_{seed}\", new)", "print(f\"seed_{seed}\", len(hits[seed]))"])]],
  wafer: [["upside down", swap("wafer", ["range(max(ys), min(ys) - 1, -1)", "range(min(ys), max(ys) + 1)"])], ["the first result counts", swap("wafer", ["die[int(row[\"x\"]), int(row[\"y\"])] = row[\"bin\"]", "die.setdefault((int(row[\"x\"]), int(row[\"y\"])), row[\"bin\"])"])], ["counts every try", swap("wafer", ["    die[int", "    tries = globals().setdefault(\"tries\", [])\n    tries.append(row[\"bin\"])\n    die[int"], ["sum(b == '1' for b in die.values()) / len(die)", "sum(b == '1' for b in tries) / len(tries)"])], ["forgets the last column", swap("wafer", ["max(xs) + 1", "max(xs)"])]],
};
