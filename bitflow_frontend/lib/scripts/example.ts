/** lib/scripts/example.ts — the script /scripts opens with. Anyone can run and change it: it only ever runs in their own browser. It isn't the answer to a task. */
export const EXAMPLE = { /** The files of this task's sample. */ files: "failing", source: `# How close do this chip's slowest paths come to being too slow?
# Slack is the time left over. Below zero, the chip can't run this fast.

slack = []
for line in open("setup.rpt"):
    if "slack (" in line:
        slack.append(float(line.split()[0]))

step = 0.05
low = int(min(slack) // step)
high = int(max(slack) // step)

for i in range(low, high + 1):
    count = sum(1 for s in slack if s // step == i)
    bar = "#" * count
    mark = "too slow" if i < 0 else ""
    print(f"{i * step:6.2f} ns  {bar:<16} {mark}")
` };
/** What it draws: how many of the 60 paths are in each step of 0.05 ns, from -0.40 ns up. For the share picture; scripts.check.ts compares it with the report. */
export const BARS = [4, 2, 0, 1, 3, 2, 0, 12, 1, 3, 0, 2, 0, 1, 2, 1, 0, 2, 0, 0, 3, 1, 1, 1];
