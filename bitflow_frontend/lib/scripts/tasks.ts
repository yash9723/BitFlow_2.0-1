/** lib/scripts/tasks.ts — the graded tasks of /scripts, as learners see them. What a script should print for given files is lib/scripts/judge.ts, on the server. */
export interface Task { id: string; n: number; part: string; title: string; xp: number; /** What to do, in **bold** and `code`. */ say: string[]; /** Help, a bit more each time. */ hints: string[]; start: string }

export const TASKS: Task[] = [
  {
    id: "failing", n: 1, part: "Timing reports", title: "How bad is it?", xp: 15,
    say: ["A signal has to arrive before the clock ticks. How much time is left over is called slack, and a path with negative slack is too slow. `setup.rpt` lists the slowest paths of a chip, one block for each, with its slack in nanoseconds on the last line.", "Print how many paths there are, how many of them fail, and the smallest slack with three decimals."],
    hints: ["Every path has exactly one line with `slack (`. It says VIOLATED or MET, but you only need the number.", "`float(line.split()[0])` is the first number on a line."],
    start: `for line in open("setup.rpt"):\n    if "slack (" in line:\n        print(line)\n`,
  },
  {
    id: "corners", n: 2, part: "Timing reports", title: "Nine corners", xp: 25,
    say: ["Silicon is slower when it's hot and faster when it's cold, and no two chips come out quite the same. So timing is checked at nine corners, each with a folder of its own: `sta/nom_ss_100C_1v60/setup.rpt` is slow silicon at 100 °C and 1.60 V. `hold.rpt` beside it lists the paths that may be too fast.", "Print the worst setup path and the worst hold path of all nine: the corner, the endpoint, and the slack with three decimals. The endpoint is the word after `Endpoint:`."],
    hints: ["`glob.glob(\"sta/*/setup.rpt\")` finds all nine files, and `path.split(\"/\")[1]` is the corner.", "The endpoint comes before the slack, so remember it until you get there. Compare numbers, not text: as text, `-0.9` comes before `-1.2`."],
    start: `import glob\n\nfor path in glob.glob("sta/*/setup.rpt"):\n    print(path)\n`,
  },
  {
    id: "where", n: 3, part: "Timing reports", title: "Where does the time go?", xp: 35,
    say: ["`path.rpt` is one path, step by step. Before you can make it faster, you have to know what's slow. Each line with a `^` or a `v` is a pin that the signal reaches: the number in front is the time, and the one before that is how long this step took.", "Print three sums with two decimals. **clock**: the time at which the clock reaches the first flip-flop, which is the first pin that ends in `/CLK`. After that, **cells** and **wires**: a line that has a fanout is the output of a cell, so its delay is the cell's. The others are wire. Stop at `data arrival time`."],
    hints: ["Split the line. The position of `^` or `v` tells you how many numbers come before it: five if there's a fanout, three if there isn't.", "The clock's part isn't a sum: the time is already on the line of the `/CLK` pin."],
    start: `for line in open("path.rpt"):\n    if "data arrival time" in line:\n        break\n    print(line.split())\n`,
  },
  {
    id: "steps", n: 4, part: "The whole run", title: "What took so long?", xp: 25,
    say: ["Making this chip took 73 programs, one after another. Each has a folder in `steps`, and `runtime.txt` in there says how long it ran, such as `00:01:27.580`.", "Print the three slowest, the slowest first: the folder's name, the seconds with one decimal, and its share of the whole run in percent without decimals."],
    hints: ["Hours, minutes and seconds: `h, m, s = text.split(\":\")`.", "Collect `(seconds, name)` for all of them first. The share needs the sum."],
    start: `import glob\n\nfor path in sorted(glob.glob("steps/*/runtime.txt")):\n    print(path, open(path).read())\n`,
  },
  {
    id: "area", n: 5, part: "The whole run", title: "What is it made of?", xp: 30,
    say: ["`stat.rpt` counts the cells of a chip: how many of each, their area in µm², and the name. In `sky130_fd_sc_hd__dfxtp_2` the kind is `dfxtp`, a flip-flop. What comes before is the library, and the number after it is the size.", "Add up all the sizes of each kind. Print the five kinds that take the most area, the largest first: the kind, how many cells, and the share of the area of all cells in percent without decimals."],
    hints: ["A line for a cell has three words, and the last one starts with `sky130_fd_sc_hd__`.", "`float(\"3.08E+03\")` is 3080. The last `_` separates the kind from the size: `name.rsplit(\"_\", 1)`."],
    start: `for line in open("stat.rpt"):\n    if "sky130_fd_sc_hd__" in line:\n        print(line.split())\n`,
  },
  {
    id: "drop", n: 6, part: "The whole run", title: "The weakest spot", xp: 30,
    say: ["Current flows to every cell through thin metal, so the voltage drops a little on the way. `voltage.csv` has the voltage that arrives at each cell. The supply gives 1.8 V.", "Find the cell that gets the least. Cells called `FILLER…`, `TAP…` and `PHY_…` only fill gaps and edges, and do nothing: leave them out. If several get equally little, take the one that comes first. Print its name, its x and y as they are in the file, and the drop in millivolts with two decimals."],
    hints: ["`csv.DictReader(open(\"voltage.csv\"))` gives you each line with the names of its columns.", "`name.startswith((\"FILLER\", \"TAP\", \"PHY_\"))` asks for all three at once."],
    start: `import csv\n\nfor row in csv.DictReader(open("voltage.csv")):\n    print(row)\n    break\n`,
  },
  {
    id: "compare", n: 7, part: "The whole run", title: "Did it help?", xp: 35,
    say: ["Somebody changed the chip, and you have the numbers from before and after: `before.json` and `after.json`, about 300 each. Did it help?", "Look at the worst slack of each corner, `timing__setup__ws__corner:…` and `timing__hold__ws__corner:…`. If one was negative before and isn't any more, print `fixed`. If it's negative now and wasn't before, print `broken`. Then the kind and the corner. Sort the lines by the alphabet. If there are none, print `no change`."],
    hints: ["`json.load(open(\"before.json\"))` is a dictionary.", "`key.split(\":\")[1]` is the corner. Collect the lines in a list, and print `sorted(lines)`."],
    start: `import json\n\nbefore = json.load(open("before.json"))\nafter = json.load(open("after.json"))\nfor key in before:\n    if "__ws__corner:" in key:\n        print(key, before[key], after[key])\n`,
  },
  {
    id: "wave", n: 8, part: "Waveforms", title: "Inside a waveform", xp: 45,
    say: ["`wave.vcd` is what a simulator writes down while a design runs. At the top, each signal gets a short code: `$var wire 1 \" full $end` means that `\"` stands for `full`, which is 1 bit wide. Then come the changes: `#4000` is a time, and `1\"` says that `full` becomes 1.", "Print how often each signal that's 1 bit wide changes, the busiest first, and by the alphabet where it's equal. The first value of a signal is what it starts with, and doesn't count as a change."],
    hints: ["A code can be any sign, also `#` or `$`. A change of one bit starts with `0`, `1`, `x` or `z`, and the rest of the line is the code.", "`sorted(counts, key=lambda name: (-counts[name], name))` sorts by two things."],
    start: `for line in open("wave.vcd"):\n    if line.startswith("$var"):\n        print(line.split())\n`,
  },
];
export const taskById = (id: unknown) => TASKS.find((t) => t.id === id);
