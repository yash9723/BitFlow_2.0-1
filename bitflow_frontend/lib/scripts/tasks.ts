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
    id: "fmax", n: 2, part: "Timing reports", title: "How fast could it go?", xp: 25,
    say: ["The slack also says how fast the chip could run. If the clock ticks every 4 ns and the slowest path has 0.5 ns left, every 3.5 ns would do. With a slack of -0.5 ns, it needs 4.5 ns.", "Each corner's folder has two small reports: `ws.max.rpt` with the worst slack, and `clock.rpt` with the clock's period, both in ns. Print all nine corners, the slowest first: the corner, and the highest clock frequency in MHz with one decimal."],
    hints: ["A period of 4 ns is 1000 / 4 = 250 MHz.", "Read both files of a corner in the same round of the loop, and collect `(mhz, corner)`. A list of those sorts itself by the number."],
    start: `import glob\n\nfor path in glob.glob("sta/*/ws.max.rpt"):\n    print(open(path).read())\n`,
  },
  {
    id: "corners", n: 3, part: "Timing reports", title: "Nine corners", xp: 25,
    say: ["Silicon is slower when it's hot and faster when it's cold, and no two chips come out quite the same. So timing is checked at nine corners, each with a folder of its own: `sta/nom_ss_100C_1v60/setup.rpt` is slow silicon at 100 °C and 1.60 V. `hold.rpt` beside it lists the paths that may be too fast.", "Print the worst setup path and the worst hold path of all nine: the corner, the endpoint, and the slack with three decimals. The endpoint is the word after `Endpoint:`."],
    hints: ["`glob.glob(\"sta/*/setup.rpt\")` finds all nine files, and `path.split(\"/\")[1]` is the corner.", "The endpoint comes before the slack, so remember it until you get there. Compare numbers, not text: as text, `-0.9` comes before `-1.2`."],
    start: `import glob\n\nfor path in glob.glob("sta/*/setup.rpt"):\n    print(path)\n`,
  },
  {
    id: "where", n: 4, part: "Timing reports", title: "Where does the time go?", xp: 35,
    say: ["`path.rpt` is one path, step by step. Before you can make it faster, you have to know what's slow. Each line with a `^` or a `v` is a pin that the signal reaches: the number in front is the time, and the one before that is how long this step took.", "Print three sums with two decimals. **clock**: the time at which the clock reaches the first flip-flop, which is the first pin that ends in `/CLK`. After that, **cells** and **wires**: a line that has a fanout is the output of a cell, so its delay is the cell's. The others are wire. Stop at `data arrival time`."],
    hints: ["Split the line. The position of `^` or `v` tells you how many numbers come before it: five if there's a fanout, three if there isn't.", "The clock's part isn't a sum: the time is already on the line of the `/CLK` pin."],
    start: `for line in open("path.rpt"):\n    if "data arrival time" in line:\n        break\n    print(line.split())\n`,
  },
  {
    id: "blame", n: 5, part: "Timing reports", title: "One cell to blame", xp: 35,
    say: ["When many paths fail, they often go through the same few cells. Fix one of those, and many paths get better at once.", "A line such as `^ fanout39/A (…)` in `setup.rpt` is a pin: the cell is called `fanout39`. For every cell, count the **failing** paths it's on. Leave out cells whose name starts with `clkbuf`, because they belong to the clock. Print the three cells that are on the most failing paths, and how many. Where it's equal, go by the alphabet."],
    hints: ["A path usually meets a cell twice, at an input and at the output. That's still one path: collect the names in a `set`.", "You only know whether a path fails when you get to its last line. So count its cells then, and start a new set."],
    start: `for line in open("setup.rpt"):\n    word = line.split()\n    if "^" in word or "v" in word:\n        print(word)\n`,
  },
  {
    id: "router", n: 6, part: "The whole run", title: "Is the router winning?", xp: 20,
    say: ["The router draws the wires in rounds. The first is quick and full of mistakes, such as wires that are too close. Each further round repairs some, and sometimes makes new ones.", "`routing.log` is what it wrote meanwhile. A round ends with a line such as `Number of violations = 211.` Print one line for each round: its number, starting at 0, and the violations. If there are more than after the round before, add the word `worse`."],
    hints: ["The lines with `Completing 100%` are not the end of a round.", "`line.split(\"=\")[1]` is what comes after the equals sign, and `.strip(\" .\\n\")` takes the full stop away. Remember the number of the round before."],
    start: `for line in open("routing.log"):\n    if "violations" in line:\n        print(line.strip())\n`,
  },
  {
    id: "power", n: 7, part: "The whole run", title: "Where does the power go?", xp: 20,
    say: ["A chip uses more power in some corners than in others. Each of the nine has a `power.rpt`, which splits the power by kind of cell. The numbers are in watts, and `1.439870e-03` is 1.44 mW.", "Print all nine corners, the hungriest first: the corner, its total in mW with two decimals, the kind of cell that uses the most there, and that kind's share of the total in percent without decimals."],
    hints: ["`float(\"1.439870e-03\")` just works.", "A line for a kind has a name, four numbers and a percentage. The fourth number is the total. The line `Total` looks the same, so keep it apart from the kinds."],
    start: `import glob\n\nfor path in glob.glob("sta/*/power.rpt"):\n    for line in open(path):\n        if line.startswith("Total"):\n            print(path, line.split())\n`,
  },
  {
    id: "steps", n: 8, part: "The whole run", title: "What took so long?", xp: 25,
    say: ["Making this chip took 73 programs, one after another. Each has a folder in `steps`, and `runtime.txt` in there says how long it ran, such as `00:01:27.580`.", "Print the three slowest, the slowest first: the folder's name, the seconds with one decimal, and its share of the whole run in percent without decimals."],
    hints: ["Hours, minutes and seconds: `h, m, s = text.split(\":\")`.", "Collect `(seconds, name)` for all of them first. The share needs the sum."],
    start: `import glob\n\nfor path in sorted(glob.glob("steps/*/runtime.txt")):\n    print(path, open(path).read())\n`,
  },
  {
    id: "grew", n: 9, part: "The whole run", title: "Where do all the cells come from?", xp: 25,
    say: ["You write some Verilog, it becomes a few hundred cells, and in the end the chip has several times as many. The tools add them on the way, to make signals stronger, to spread the clock, and to fill the gaps.", "Some steps leave their numbers in `or_metrics_out.json`. Look at `design__instance__count`, which isn't in all of them. Print each step that changed it, in the order of the run: the folder's name and the change with its sign, such as `+67`. End with a line with the first and the last number, such as `432 to 945`."],
    hints: ["`if \"design__instance__count\" in numbers` tells you whether it's there.", "The folders start with their number, so `sorted()` puts them in order. `f\"{change:+d}\"` writes the sign."],
    start: `import glob\nimport json\n\nfor path in sorted(glob.glob("steps/*/or_metrics_out.json")):\n    numbers = json.load(open(path))\n    print(path, len(numbers))\n`,
  },
  {
    id: "area", n: 10, part: "The whole run", title: "What is it made of?", xp: 30,
    say: ["`stat.rpt` counts the cells of a chip: how many of each, their area in µm², and the name. In `sky130_fd_sc_hd__dfxtp_2` the kind is `dfxtp`, a flip-flop. What comes before is the library, and the number after it is the size.", "Add up all the sizes of each kind. Print the five kinds that take the most area, the largest first: the kind, how many cells, and the share of the area of all cells in percent without decimals."],
    hints: ["A line for a cell has three words, and the last one starts with `sky130_fd_sc_hd__`.", "`float(\"3.08E+03\")` is 3080. The last `_` separates the kind from the size: `name.rsplit(\"_\", 1)`."],
    start: `for line in open("stat.rpt"):\n    if "sky130_fd_sc_hd__" in line:\n        print(line.split())\n`,
  },
  {
    id: "drop", n: 11, part: "The whole run", title: "The weakest spot", xp: 30,
    say: ["Current flows to every cell through thin metal, so the voltage drops a little on the way. `voltage.csv` has the voltage that arrives at each cell. The supply gives 1.8 V.", "Find the cell that gets the least. Cells called `FILLER…`, `TAP…` and `PHY_…` only fill gaps and edges, and do nothing: leave them out. If several get equally little, take the one that comes first. Print its name, its x and y as they are in the file, and the drop in millivolts with two decimals."],
    hints: ["`csv.DictReader(open(\"voltage.csv\"))` gives you each line with the names of its columns.", "`name.startswith((\"FILLER\", \"TAP\", \"PHY_\"))` asks for all three at once."],
    start: `import csv\n\nfor row in csv.DictReader(open("voltage.csv")):\n    print(row)\n    break\n`,
  },
  {
    id: "flops", n: 12, part: "The whole run", title: "Where do the flip-flops sit?", xp: 30,
    say: ["`chip.def` is the layout as text: `- _697_ sky130_fd_sc_hd__dfxtp_2 + PLACED ( 12880 57120 ) FS ;` is a cell called `_697_`, what it is, and where its corner lies. The line `UNITS DISTANCE MICRONS 1000` says how many of these units make 1 µm.", "Flip-flops are the cells whose kind starts with `df`. Print `count` and how many there are. Then `x` with the smallest and the largest x in µm, and `y` in the same way, with two decimals: `x 12.42 to 110.40`."],
    hints: ["Not every cell line is `+ PLACED`: some say `+ SOURCE TIMING + PLACED`. Look for the `(` instead of counting words.", "`decap` and `dlygate` also start with d, but they aren't flip-flops."],
    start: `for line in open("chip.def"):\n    if "sky130_fd_sc_hd__df" in line:\n        print(line.split())\n`,
  },
  {
    id: "compare", n: 13, part: "The whole run", title: "Did it help?", xp: 35,
    say: ["Somebody changed the chip, and you have the numbers from before and after: `before.json` and `after.json`, about 300 each. Did it help?", "Look at the worst slack of each corner, `timing__setup__ws__corner:…` and `timing__hold__ws__corner:…`. If one was negative before and isn't any more, print `fixed`. If it's negative now and wasn't before, print `broken`. Then the kind and the corner. Sort the lines by the alphabet. If there are none, print `no change`."],
    hints: ["`json.load(open(\"before.json\"))` is a dictionary.", "`key.split(\":\")[1]` is the corner. Collect the lines in a list, and print `sorted(lines)`."],
    start: `import json\n\nbefore = json.load(open("before.json"))\nafter = json.load(open("after.json"))\nfor key in before:\n    if "__ws__corner:" in key:\n        print(key, before[key], after[key])\n`,
  },
  {
    id: "fanout", n: 14, part: "The whole run", title: "The busiest wire", xp: 40,
    say: ["A wire that goes to many cells is slow and hard to route. `chip.nl.v` is the finished chip as Verilog, with nothing in it but cells and the wires between them. In `.A1(\\mem[9][2] ),` the pin is `A1` and the wire is `mem[9][2]`: the backslash and the space after it only protect the brackets.", "A cell's outputs are called `X`, `Y` and `Q`, and all its other pins are inputs. Print the three wires that go to the most inputs, and to how many. Where it's equal, go by the alphabet."],
    hints: ["A cell goes on over several lines, but a pin and its wire are always on one: `re.findall(r\"\\.(\\w+)\\(([^)]*)\\)\", text)` finds all of them.", "`wire.strip().lstrip(\"\\\\\")` takes away the space and the backslash."],
    start: `import re\n\ntext = open("chip.nl.v").read()\nprint(re.findall(r"\\.(\\w+)\\(([^)]*)\\)", text)[:20])\n`,
  },
  {
    id: "wave", n: 15, part: "Waveforms", title: "Inside a waveform", xp: 45,
    say: ["`wave.vcd` is what a simulator writes down while a design runs. At the top, each signal gets a short code: `$var wire 1 \" full $end` means that `\"` stands for `full`, which is 1 bit wide. Then come the changes: `#4000` is a time, and `1\"` says that `full` becomes 1.", "Print how often each signal that's 1 bit wide changes, the busiest first, and by the alphabet where it's equal. The first value of a signal is what it starts with, and doesn't count as a change."],
    hints: ["A code can be any sign, also `#` or `$`. A change of one bit starts with `0`, `1`, `x` or `z`, and the rest of the line is the code.", "`sorted(counts, key=lambda name: (-counts[name], name))` sorts by two things."],
    start: `for line in open("wave.vcd"):\n    if line.startswith("$var"):\n        print(line.split())\n`,
  },
  {
    id: "lost", n: 16, part: "Waveforms", title: "The write that got lost", xp: 45,
    say: ["This is a queue for 16 bytes. Somebody writes when `wr_en` is 1 as the clock goes up. If `full` is also 1 at that moment, the byte is lost, and nobody is told.", "Go through `wave.vcd` and find all the lost writes. What counts is the value of `wr_en` and `full` just **before** the clock goes up. Changes with the same time as the clock happen because of it, so they come after it, wherever they are in the file. Print `lost` and how many, and then the time of each in ns, one per line. The file counts in ps: `#4000` is 4 ns."],
    hints: ["Read everything with the same time first. Then look at the values from before, and only then put in the new ones.", "The clock goes up when it was 0 and is 1 now."],
    start: `for line in open("wave.vcd"):\n    if line.startswith("$var") or line.startswith("#"):\n        print(line.strip())\n`,
  },
  {
    id: "uart", n: 17, part: "Waveforms", title: "What did the wire say?", xp: 60,
    say: ["A chip said something over a serial line. All you have is the wire: `tx` in `wave.vcd`. Print the text.", "The wire is 1 while nothing happens. Each letter starts with one bit that's 0. Then come the 8 bits of its code, the **lowest first**, and at least one bit that's 1. A bit takes 64 ns. The next letter can follow at once, or after any pause. The file counts in ps: `#4000` is 4 ns."],
    hints: ["First turn the file into a list of the times at which `tx` changes, and what it becomes. Then write a function that says what `tx` is at any time.", "A letter starts at the time t when `tx` falls. Look in the middle of each bit: the first one at t + 96 ns, the next at t + 160 ns. Then wait for the next fall after the eighth bit.", "`chr(code)` makes a letter out of a number."],
    start: `for line in open("wave.vcd"):\n    print(line.strip())\n`,
  },
  {
    id: "bugs", n: 18, part: "Regressions", title: "Forty runs, how many bugs?", xp: 45,
    say: ["Overnight, the same test ran 40 times, each time with another random seed. Many failed, but surely not for forty reasons.", "Each run left a log, such as `logs/seed_17.log`. A good one says `PASSED`. In a bad one, only the **first** line with `ERROR` counts, since later ones may just follow from it, and its kind is the word before the colon: `ERROR data: …`. A log with neither stopped too early: its kind is `stopped`.", "Print `passed 11 of 40`. Then print each kind, how many runs it hit, and the lowest seed that shows it, so that somebody can repeat it. The most frequent comes first. Where it's equal, go by the alphabet."],
    hints: ["Seeds are numbers: as text, `108` comes before `17`.", "A dictionary from the kind to a list of seeds has all you need: `len(seeds)` and `min(seeds)`."],
    start: `import glob\n\nfor path in glob.glob("logs/*.log"):\n    print(path)\n    print(open(path).read())\n    break\n`,
  },
  {
    id: "suite", n: 19, part: "Regressions", title: "Which tests could you drop?", xp: 50,
    say: ["Coverage says what a test has tried. Here it's a queue, and `level_3.write` was hit when somebody wrote while it held 3 bytes. Each file in `cover` is one test with its hits. Many tests try the same things.", "Choose tests one after another. Always take the one that hits the most things that no chosen test has hit. If several are equal, take the lowest seed. Stop when no test adds anything. Print each one you took and how many new things it added: `seed_17 31`. End with `never` and how many things no test ever hit."],
    hints: ["For each test, make a `set` of the names with a hit count above 0.", "`len(hits[test] - seen)` is what a test would add now. It changes after every choice, so work it out again each time."],
    start: `import glob\n\nfor path in glob.glob("cover/*.txt"):\n    print(path, open(path).read().split("\\n")[:3])\n`,
  },
  {
    id: "wafer", n: 20, part: "Wafers", title: "Draw the wafer", xp: 40,
    say: ["A tester has tried every chip on a wafer and written `wafer.csv`: the column `x`, the row `y`, and a bin. Bin 1 works, and every other bin is a kind of failure. Rows count from the bottom up. Some chips were tried again, because the needles had no good contact. Their last result is the one that counts.", "Draw the wafer, the highest row first, and the columns from the lowest to the highest: `1` for a chip that works, `X` for one that doesn't, and `.` where there's none. Under it, print the yield, the share of chips that work, in percent with one decimal: `yield 81.2%`."],
    hints: ["A dictionary with `(x, y)` as its key keeps the last result by itself.", "The rows go from the highest `y` down to the lowest: `range(top, bottom - 1, -1)`."],
    start: `import csv\n\nfor row in csv.DictReader(open("wafer.csv")):\n    print(row)\n    break\n`,
  },
];
export const taskById = (id: unknown) => TASKS.find((t) => t.id === id);
