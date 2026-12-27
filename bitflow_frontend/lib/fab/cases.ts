/**
 * lib/fab/cases.ts — the eight cases of /fab: wafers with something wrong, and a log of what they went through. SERVER ONLY: it holds who did it
 * (scripts/check-bundle-leaks.ts looks for that). Everything is made up, from a number, so it's the same every time. How they're solved is real: engineers compare what the bad
 * wafers have in common and the good ones don't, look at the shape of the damage, and ask what was even there at the time. `scripts/fab.check.ts` works each one out
 * from what the page shows and makes sure exactly one option is left.
 */
import { dice } from "@/lib/live/grid";
import { SIDE, SPOTS, type OpenCase, type Wafer } from "./case";

export interface Case extends OpenCase { answer: string; why: string; /** Which wafers are damaged, in the way the question means. */ bad: boolean[]; /** Did this wafer meet that suspect? Left out where the answer isn't a machine they have in common. */ met?: (w: Wafer, i: number, option: string) => boolean; /** Suspects the log alone can't clear, and what does. */ cleared?: Record<string, string> }
type Hurt = (x: number, y: number, i: number, roll: () => number) => boolean;
const R = 97, id = (i: number) => `W${String(i + 1).padStart(2, "0")}`, at = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const cloud: Hurt = (x, y, i, roll) => roll() < 0.42 * Math.exp(-((x - 22 + ((i * 13) % 17)) ** 2 + (y + 12 - ((i * 7) % 19)) ** 2) / 2600);
const ring: Hurt = (x, y, _i, roll) => Math.hypot(x, y) > R - 24 && roll() < 0.72;
const everywhere: Hurt = (_x, _y, _i, roll) => roll() < 0.3;
const scratch: Hurt = (x, y, i) => { const a = 0.35 + ((i * 29) % 13) / 40, c = [-140 * Math.cos(a), -140 * Math.sin(a)], d = Math.hypot(x - c[0], y - c[1]), t = Math.atan2(y - c[1], x - c[0]) - a; return Math.abs(d - 150) < SIDE * 0.52 && Math.abs(t) < 0.42; };
/** One place in every printing field of three by two chips. */
const field: Hurt = (x, y) => { const c = Math.round(x / SIDE - 0.5), r = Math.round(y / SIDE - 0.5); return ((c % 3) + 3) % 3 === 1 && ((r % 2) + 2) % 2 === 0; };

function wafers(seed: number, n: number, did: (i: number) => string[], hurt: (i: number) => Hurt[], dust = 0.035): Wafer[] {
  const roll = dice(seed); return Array.from({ length: n }, (_, i) => { const h = hurt(i); return { id: id(i), did: did(i), map: SPOTS.map((s) => (h.map((f) => f(s.x, s.y, i, roll)).includes(true) || roll() < dust ? "1" : "0")).join("") }; });
}
const col = (s: string) => (w: Wafer, _i: number, o: string) => w.did.includes(o) || w.did.some((d) => d.startsWith(`${o} `) || d.startsWith(`${o},`)) || (s !== "" && w.did.includes(`${s} ${o}`));
const all: Omit<Case, "n">[] = [];

{ // 1: what do the bad ones have in common?
  const P = "121221211212", E = "312321323112", F = "211212122121", bad = [...E].map((e) => e === "3");
  all.push({ id: "in-common", title: "Four bad wafers", story: "Twelve wafers of the same chip. Four of them came out with a cloud of broken chips. Each wafer was printed, etched and polished, and the factory has more than one machine for each.", notes: [], columns: ["Printed by", "Etched by", "Polished by"],
    wafers: wafers(11, 12, (i) => [`Printer ${P[i]}`, `Etcher ${E[i]}`, `Polisher ${F[i]}`], (i) => (bad[i] ? [cloud] : [])), question: "Which machine would you stop?", options: ["Printer 1", "Printer 2", "Etcher 1", "Etcher 2", "Etcher 3", "Polisher 1", "Polisher 2"],
    answer: "Etcher 3", why: "All four bad wafers were etched by Etcher 3, and no good one was. Every other machine also made good wafers. This is the first thing a yield engineer does: look for the one machine the bad wafers share.", bad, met: col("") });
}
{ // 2: a machine with two chambers
  const n = 16, bad = Array.from({ length: n }, (_, i) => i % 2 === 1);
  all.push({ id: "every-second", title: "Every second wafer", story: "Sixteen wafers from one box, and all of them went through the same machines, in this order. Yet some are fine and some aren't.", notes: ["The etcher has two chambers. The first wafer goes into A, the next into B, and so on in turn.", "The film machine has four chambers, 1 to 4, and takes the wafers in turn as well.", "The printer and the polisher take one wafer at a time."], columns: ["Place in the box"],
    wafers: wafers(22, n, (i) => [String(i + 1)], (i) => (bad[i] ? [ring] : [])), question: "What's wrong?", options: ["Etcher, chamber A", "Etcher, chamber B", "Film machine, chamber 1", "Film machine, chamber 2", "Film machine, chamber 3", "Film machine, chamber 4", "The printer", "The polisher"],
    answer: "Etcher, chamber B", why: "The 2nd, 4th, 6th and every other even wafer has a broken rim. Only something that happens to every second wafer fits, and chamber B gets exactly those. A chamber of the film machine would have spoiled every fourth one.", bad,
    met: (_w, i, o) => (o === "Etcher, chamber A" ? i % 2 === 0 : o === "Etcher, chamber B" ? i % 2 === 1 : o.startsWith("Film") ? i % 4 === Number(o.at(-1)) - 1 : true) });
}
{ // 3: the mask
  const P = "1221211212", bad = [...P].map(() => true);
  all.push({ id: "same-place", title: "The same place, again and again", story: "Ten wafers, and every one of them has broken chips in a strangely regular pattern. The printer doesn't print a whole wafer at once: it prints a field of three by two chips, moves on, and prints the next.", notes: ["Both printers use the same set of masks.", "We looked at 40 chips from the bad places. On 39 of them, two wires of metal 3 are joined, always the same two."], columns: ["Printed by", "Polished by"],
    wafers: wafers(33, 10, (i) => [`Printer ${P[i]}`, `Polisher ${"2112122121"[i]}`], () => [field]), question: "Where do you look?", options: ["Printer 1", "Printer 2", "The mask of metal 1", "The mask of metal 2", "The mask of metal 3", "The mask of metal 4", "Polisher 1", "Polisher 2"],
    answer: "The mask of metal 3", why: "The damage comes back once in every printing field, so it's in what gets printed. Both printers show it, so it's in what they share: the masks. And the joined wires are in metal 3. There's probably a speck on that mask, and it's copied onto every wafer until somebody cleans it.", bad,
    met: (w, _i, o) => (o.startsWith("The mask") ? true : w.did.includes(o)), cleared: { "The mask of metal 1": "The joined wires are in metal 3, and this mask only draws metal 1.", "The mask of metal 2": "The joined wires are in metal 3, and this mask only draws metal 2.", "The mask of metal 4": "The joined wires are in metal 3, and this mask only draws metal 4." } });
}
{ // 4: since when?
  const n = 14, E = "12211221121221", P = "21212112212121", F = "12121212121212", t0 = 12 * 60 + 40, e = (i: number) => t0 + i * 14, p = (i: number) => e(i) + 47, f = (i: number) => p(i) + 38, since = 15 * 60 + 5, bad = Array.from({ length: n }, (_, i) => P[i] === "2" && p(i) >= since);
  all.push({ id: "since-when", title: "It was fine this morning", story: "Fourteen wafers over one afternoon. The machines are the same all day, so the question isn't only which one, but since when.", notes: ["13:30  Etcher 1 is cleaned.", "14:20  Furnace 2 gets a new gas bottle.", "15:05  Polisher 2 gets a new pad.", "15:20  Polisher 1 gets a new pad.", "15:40  Etcher 2 is cleaned."], columns: ["Etched", "Polished", "Heated"],
    wafers: wafers(44, n, (i) => [`Etcher ${E[i]}, ${at(e(i))}`, `Polisher ${P[i]}, ${at(p(i))}`, `Furnace ${F[i]}, ${at(f(i))}`], (i) => (bad[i] ? [everywhere] : [])), question: "What started it?", options: ["Etcher 1, cleaned at 13:30", "Furnace 2, gas at 14:20", "Polisher 2, pad at 15:05", "Polisher 1, pad at 15:20", "Etcher 2, cleaned at 15:40"],
    answer: "Polisher 2, pad at 15:05", why: "Polisher 2 made good wafers until five past three and only bad ones since. Every other machine still made good wafers after its own change. The new pad needs a look, and so does the way it was put in.", bad,
    met: (w, _i, o) => { const m = /^(\w+ \d), .* (\d\d:\d\d)$/.exec(o)!; return w.did.some((d) => d.startsWith(m[1]) && d.slice(-5) >= m[2]); } });
}
{ // 5: an alibi
  const G = "121121221122", A = "121121221122", bad = [...A].map((a) => a === "2"), M = "211212112212";
  all.push({ id: "alibi", title: "Two suspects, one alibi", story: "Some wafers have a long scratch. The log points at two machines at once: every scratched wafer met both of them, and no other wafer met either. One of the two can't have done it.", notes: ["The columns are in the order things happened.", "Under the microscope, the scratch cuts wires of metal 4. The glass and the wires below it are untouched."], columns: ["Glass under metal 4 polished by", "Metal 4 printed by", "After etching metal 4, carried by"],
    wafers: wafers(55, 12, (i) => [`Polisher ${G[i]}`, `Printer ${M[i]}`, `Arm ${A[i]}`], (i) => (bad[i] ? [scratch] : [])), question: "Who scratched them?", options: ["Polisher 1", "Polisher 2", "Printer 1", "Printer 2", "Arm 1", "Arm 2"],
    answer: "Arm 2", why: "Polisher 2 has an alibi: when it polished the glass, metal 4 wasn't there yet, so it can't have cut it, and the glass itself is untouched. Arm 2 carried the wafers when metal 4 had just been made. The log can only say who was there. What's damaged says when.", bad, met: col(""), cleared: { "Polisher 2": "Every scratched wafer met it, true. But when it polished the glass, was there any metal 4 to scratch?" } });
}
{ // 6: only together
  const F = "212122121211", E = "121211221221", bad = [...F].map((f, i) => f === "2" && E[i] === "1");
  all.push({ id: "together", title: "Nobody did it alone", story: "Twelve wafers, and no single machine fits. Film machine 2 also made good wafers, and so did Etcher 1.", notes: ["Film machine 2 lays the metal on a little thicker than Film machine 1. It's still within the limits.", "Etcher 1 stops a little earlier than Etcher 2. It's still within the limits."], columns: ["Metal laid on by", "Etched by"],
    wafers: wafers(66, 12, (i) => [`Film machine ${F[i]}`, `Etcher ${E[i]}`], (i) => (bad[i] ? [cloud, everywhere] : [])), question: "What do the bad wafers have in common?", options: ["Film machine 1", "Film machine 2", "Etcher 1", "Etcher 2", "Film machine 1, then Etcher 1", "Film machine 1, then Etcher 2", "Film machine 2, then Etcher 1", "Film machine 2, then Etcher 2"],
    answer: "Film machine 2, then Etcher 1", why: "A thick film and an early stop: together they leave some metal between the wires, and wires join. Either one alone is fine. Factories lose a lot of time on faults like this, because each machine passes its own check.", bad,
    met: (w, _i, o) => o.split(", then ").every((m) => w.did.includes(m)) });
}
{ // 7: two shapes at once
  const F = "112212211212", E = "231123132321", bad = [...E].map((e) => e === "3"), other = [...F].map((f) => f === "2");
  all.push({ id: "two-at-once", title: "Two troubles at once", story: "Nearly every wafer here is bad in some way. Counting broken chips won't help: look at where they are. One trouble breaks the rim, and another breaks chips all over the wafer.", notes: [], columns: ["Metal laid on by", "Etched by", "Polished by"],
    wafers: wafers(77, 12, (i) => [`Film machine ${F[i]}`, `Etcher ${E[i]}`, `Polisher ${"121122121221"[i]}`], (i) => [...(bad[i] ? [ring] : []), ...(other[i] ? [everywhere] : [])]), question: "Which machine breaks the rim?", options: ["Film machine 1", "Film machine 2", "Etcher 1", "Etcher 2", "Etcher 3", "Polisher 1", "Polisher 2"],
    answer: "Etcher 3", why: "The wafers with a broken rim are the ones from Etcher 3. Film machine 2 has a trouble of its own, all over the wafer. If you only count broken chips, the two get mixed up, and that's why engineers look at the map before the number.", bad, met: col(""), cleared: { "Film machine 2": "It does have a problem: its wafers have broken chips all over. But the question is about the rim." } });
}
{ // 8: nothing
  const n = 20, seedOf = 88, P = "12212112122112121221", E = "31223113212332112323", w = wafers(seedOf, n, (i) => [`Printer ${P[i]}`, `Etcher ${E[i]}`, `Polisher ${"21122121122121211212"[i]}`], () => [], 0.07);
  all.push({ id: "worst-one", title: "The worst wafer of the day", story: "Twenty wafers, and your manager points at the worst one: \"That's a disgrace. Which machine did it?\"", notes: ["The dust counters say: expect about 9 broken chips on a wafer today."], columns: ["Printed by", "Etched by", "Polished by"], wafers: w,
    question: "Which machine would you stop?", options: ["Printer 1", "Printer 2", "Etcher 1", "Etcher 2", "Etcher 3", "Polisher 1", "Polisher 2", "None of them"],
    answer: "None of them", why: "With 9 broken chips expected, some wafers get 3 and some get 15, by luck alone. In twenty wafers, one like this is nothing special. The broken chips are scattered with no shape, and the same machines made the best wafers of the day too. Stopping a machine for this costs money and finds nothing.", bad: Array.from({ length: n }, () => false), met: (x, _i, o) => x.did.includes(o) });
}

export const CASES: Case[] = all.map((c, i) => ({ ...c, n: i + 1 }));
export const caseById = (v: unknown) => CASES.find((c) => c.id === v) ?? null;
export function open(c: Case): OpenCase { const { answer: _a, why: _w, bad: _b, met: _m, cleared: _c, ...rest } = c; return rest; }

/** Is it this one? If not, one piece of evidence that says so, from what the page shows anyway. */
export function judge(c: Case, option: string): { right: true; why: string } | { right: false; say: string } {
  if (option === c.answer) return { right: true, why: c.why };
  if (c.cleared?.[option]) return { right: false, say: c.cleared[option] };
  if (c.id === "worst-one") { const k = (o: string) => { const l = c.wafers.filter((w) => w.did.includes(o)).map((w) => [...w.map].filter((v) => v === "1").length); return [Math.min(...l), Math.round(l.reduce((a, b) => a + b, 0) / l.length)]; }, [low, mean] = k(option); return { right: false, say: `${option} also made a wafer with only ${low} broken chips, and ${mean} on average. Is that more than you'd expect today?` }; }
  const fine = c.wafers.findIndex((w, i) => !c.bad[i] && c.met!(w, i, option)), missed = c.wafers.findIndex((w, i) => c.bad[i] && !c.met!(w, i, option)), what = c.id === "alibi" ? "has a scratch" : c.id === "two-at-once" || c.id === "every-second" ? "has a broken rim" : "is bad", ok = c.id === "alibi" ? "has no scratch" : c.id === "two-at-once" || c.id === "every-second" ? "has a good rim" : "is fine";
  if (fine >= 0) return { right: false, say: `Look at ${c.wafers[fine].id}. It met that too, and it ${ok}.` };
  if (missed >= 0) return { right: false, say: `Look at ${c.wafers[missed].id}. It ${what}, and it never met that.` };
  return { right: false, say: "The wafers don't rule it out, but something else in the notes does." };
}
