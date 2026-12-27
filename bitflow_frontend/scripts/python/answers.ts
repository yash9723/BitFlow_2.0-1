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
};
