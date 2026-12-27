/**
 * lib/firmware/judge.ts — does a program do what its task asks (lib/firmware/tasks.ts)? SERVER ONLY. It runs on the board with a software CPU, with buttons pressed at times nobody can
 * know beforehand, and what counts is only what the LEDs and the serial line did. A verdict says what was seen, in the task's own terms.
 */
import { PartsCore } from "@/lib/core/machine";
import { dice } from "@/lib/live/grid";
import { Board, TICKS, type Event, type Image } from "./board";
import { taskById } from "./tasks";

export type Verdict = { ok: true; say: string } | { ok: false; say: string };
const MS = TICKS / 1000, no = (say: string): Verdict => ({ ok: false, say }), secs = (t: number) => `${(t / TICKS).toFixed(t < TICKS / 10 ? 3 : 2)} s`, bin = (v: number) => `0b${(v & 255).toString(2).padStart(8, "0")}`;

/** The program on the board for so many seconds. */
function play(image: Image, seconds: number, events: readonly Event[] = []): Board {
  const b = new Board(image, new PartsCore(), events); b.shown = []; b.run(Math.round(seconds * TICKS)); return b;
}
/** What stopped it, if it didn't just go wrong quietly. */
const crashed = (b: Board) => (b.stray ? no(`The program ${b.stray.store ? "wrote to" : "read from"} an address where there's no memory, after ${secs(b.time)}.`) : null);
/** The LEDs at a moment: the last change up to then. */
const at = (b: Board, t: number) => { let v = 0; for (const [when, x] of b.shown!) { if (when > t) break; v = x; } return v; };
/** When one LED changed, and what it became. */
const flips = (b: Board, bit: number) => { const out: [number, number][] = []; let was = 0; for (const [t, v] of b.shown!) { const now = (v >> bit) & 1; if (now !== was) out.push([t, now]); was = now; } return out; };
/** One LED turning over every `every` ticks, within 3%. */
function steady(b: Board, bit: number, every: number, seconds: number): Verdict | null {
  const f = flips(b, bit); if (f.length < 2) return no(`LED ${bit} ${f.length ? "changed only once" : "never changed"} in ${seconds} seconds.`);
  if (f[0][1] !== 1) return no(`LED ${bit} has to go on first.`);
  for (let i = 1; i < f.length; i++) { const gap = f[i][0] - f[i - 1][0]; if (Math.abs(gap - every) > every * 0.03 + 40) return no(`LED ${bit} was ${f[i - 1][1] ? "on" : "off"} for ${secs(gap)}. It should be ${secs(every)}.`); }
  const want = Math.floor((seconds * TICKS) / every); return f.length < want - 1 ? no(`LED ${bit} stopped changing after ${secs(f[f.length - 1][0])}.`) : null;
}
const others = (b: Board, mask: number, value = 0) => b.shown!.find(([, v]) => (v & mask) !== value);

const HOW: Record<string, (image: Image, roll: () => number) => Verdict> = {
  light(image) {
    const b = play(image, 1), bad = crashed(b); if (bad) return bad; if (b.leds === 8) return b.shown!.length === 1 || b.shown!.every(([t]) => t < 500) ? { ok: true, say: "LED 3 is on, and the others are off." } : no("It ends up right, but the LEDs changed on the way. Set them once.");
    return no(b.leds === 0 ? "All the LEDs are off." : b.leds & 8 ? `LED 3 is on, but so is ${[...Array(8).keys()].filter((i) => i !== 3 && b.leds & (1 << i)).map((i) => `LED ${i}`).join(" and ")}.` : `The LEDs show ${bin(b.leds)}. LED 3 is the fourth from the right.`);
  },
  blink(image) {
    const b = play(image, 5), bad = crashed(b); if (bad) return bad; const o = others(b, 0xfe); if (o) return no(`After ${secs(o[0])} the LEDs showed ${bin(o[1])}. Only LED 0 should ever be on.`);
    return steady(b, 0, TICKS / 2, 5) ?? { ok: true, say: `LED 0 changes every ${secs(flips(b, 0)[1][0] - flips(b, 0)[0][0])}.` };
  },
  follow(image, roll) {
    const events: { at: number; button: number }[] = []; for (let t = 4000, was = 0; t < 4 * TICKS; t += 3000 + roll() * 9000) { let v = was; while (v === was) v = Math.floor(roll() * 64); events.push({ at: Math.round(t), button: (was = v) }); }
    const b = play(image, 4.2, events), bad = crashed(b); if (bad) return bad; if (at(b, 3900)) return no(`Nothing is held, and the LEDs show ${bin(at(b, 3900))}.`);
    for (const [i, e] of events.entries()) { const until = events[i + 1]?.at ?? 4.2 * TICKS, got = at(b, until - 1); if (got !== e.button) return no(`With ${bin(e.button)} on the buttons, the LEDs show ${bin(got)}.`); const late = b.shown!.filter(([t]) => t > e.at + 1000 && t < until); if (late.length) return no("The LEDs kept changing while the buttons stood still."); }
    return { ok: true, say: `Right for all ${events.length} ways of pressing them.` };
  },
  "one-bit"(image, roll) {
    const events: { at: number; button: number }[] = []; let t = 5000; for (let i = 0; i < 9; i++) { const extra = Math.floor(roll() * 32) << 1; events.push({ at: Math.round(t), button: 1 | extra }); t += 1500 + roll() * 15000; events.push({ at: Math.round(t), button: extra }); t += 1500 + roll() * 6000; }
    const b = play(image, t / TICKS + 0.1, events), bad = crashed(b); if (bad) return bad; if (at(b, 4900) !== 0x2a) return no(`Before anything is pressed the LEDs show ${bin(at(b, 4900))}. They should be ${bin(0x2a)}.`);
    const o = b.shown!.find(([, v]) => (v & 0x7f) !== 0x2a); if (o) return no(`After ${secs(o[0])} the LEDs showed ${bin(o[1])}. LEDs 0 to 6 have to stay ${bin(0x2a)}.`);
    for (let i = 0; i < 9; i++) { const down = events[i * 2].at, up = events[i * 2 + 1].at, want = i % 2 ? 0 : 1; if (at(b, up - 1) >> 7 !== want) return no(`Button 0 went down for the ${["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"][i]} time, and LED 7 is ${want ? "off" : "on"}. It should be ${want ? "on" : "off"}.`); const n = flips(b, 7).filter(([x]) => x > down && x < (events[i * 2 + 2]?.at ?? b.time)).length; if (n !== 1) return no(`LED 7 changed ${n} times for one press.`); }
    return { ok: true, say: "Nine presses, nine changes, and the other LEDs never moved." };
  },
  runner(image) {
    const b = play(image, 4), bad = crashed(b); if (bad) return bad; const s = b.shown!; if (s.length < 5) return no("The light doesn't move."); const first = s.findIndex(([, v]) => v === 1); if (first < 0 || s.slice(0, first).some(([, v]) => v)) return no("The light should start at LED 0.");
    const run = s.slice(first), way = [...Array(8).keys(), ...[6, 5, 4, 3, 2, 1]];
    for (const [i, [t, v]] of run.entries()) { const want = 1 << way[i % 14]; if (v !== want) return no(`After ${secs(t)} the LEDs showed ${bin(v)}. LED ${way[i % 14]} should be on, and only that one.`); if (i) { const gap = t - run[i - 1][0]; if (Math.abs(gap - TICKS / 10) > 250) return no(`The light stayed on LED ${way[(i - 1) % 14]} for ${secs(gap)}. It should be ${secs(TICKS / 10)}.`); } }
    return run.length < 36 ? no(`The light stopped after ${secs(run[run.length - 1][0])}.`) : { ok: true, say: "Up and down, a tenth of a second on each LED." };
  },
  bounce(image, roll) {
    const events: Event[] = [], done: number[] = []; let t = 8000; const flicker = (to: number) => { const n = 2 + Math.floor(roll() * 5), span = (3 + roll() * 7) * MS, cuts = Array.from({ length: n * 2 }, () => roll() * span).sort((x, y) => x - y); events.push({ at: Math.round(t), button: to }); cuts.forEach((c, i) => events.push({ at: Math.round(t + 1 + c), button: i % 2 ? to : 1 - to })); };
    for (let i = 0; i < 12; i++) { flicker(1); t += (50 + 12 + roll() * 200) * MS; flicker(0); t += (60 + roll() * 200) * MS; done.push(t); }
    const b = play(image, t / TICKS + 0.1, events), bad = crashed(b); if (bad) return bad; if (at(b, 7900)) return no("Before the first press the count should be 0.");
    for (const [i, end] of done.entries()) { const got = at(b, end); if (got !== i + 1) return no(got > i + 1 ? `After ${i + 1} ${i ? "presses" : "press"} the count is ${got}. Some bounces were counted.` : `After ${i + 1} ${i ? "presses" : "press"} the count is ${got}. A press was missed.`); }
    return { ok: true, say: "Twelve presses, each bouncing in its own way, and the count is 12." };
  },
  dim(image) {
    const b = play(image, 2), bad = crashed(b); if (bad) return bad; const o = b.shown!.find(([t, v]) => t > 2000 && !(v & 2)); if (o || !(at(b, 2000) & 2)) return no("LED 1 should be on all the time."); const e = b.shown!.find(([, v]) => v & 0xfc); if (e) return no(`LEDs 2 to 7 should stay off. After ${secs(e[0])} they showed ${bin(e[1])}.`);
    const f = flips(b, 0).filter(([t]) => t > 5000); if (f.length < 4) return no(at(b, b.time) & 1 ? "LED 0 is on all the time." : "LED 0 is off all the time."); let lit = 0, slowest = 0; for (let i = 1; i < f.length; i++) if (f[i - 1][1]) lit += f[i][0] - f[i - 1][0]; const ups = f.filter(([, v]) => v).map(([x]) => x); for (let i = 1; i < ups.length; i++) slowest = Math.max(slowest, ups[i] - ups[i - 1]);
    if (slowest > 500) return no(`One cycle takes ${(slowest / MS).toFixed(1)} milliseconds, and people see that as flicker. Ten is the most.`); const share = lit / (f[f.length - 1][0] - f[0][0]); return Math.abs(share - 0.25) > 0.02 ? no(`LED 0 is lit ${Math.round(share * 100)}% of the time. It should be 25%.`) : { ok: true, say: `LED 0 is lit ${Math.round(share * 100)}% of the time, ${Math.round(TICKS / ((ups[ups.length - 1] - ups[0]) / (ups.length - 1)))} times a second.` };
  },
  two(image) {
    const b = play(image, 9), bad = crashed(b); if (bad) return bad; const o = others(b, 0xfc); if (o) return no(`After ${secs(o[0])} the LEDs showed ${bin(o[1])}. Only LEDs 0 and 1 should ever be on.`);
    return steady(b, 0, TICKS * 0.3, 9) ?? steady(b, 1, TICKS * 0.7, 9) ?? { ok: true, say: "Both keep their own time." };
  },
};
/** `seed`: other moments every time, so a program can't be written for one test. */
export function judge(id: string, image: Image, seed: number): Verdict { if (!taskById(id)) throw new Error(`no task ${id}`); return HOW[id](image, dice(seed)); }
export const JUDGED = Object.keys(HOW);
