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

/** A board to talk to: run it a bit, do something to it, see what comes back. */
const start = (image: Image) => new Board(image, new PartsCore()), bytes = (s: string) => [...s].map((c) => c.charCodeAt(0)), quote = (s: string) => JSON.stringify(s.length > 60 ? `${s.slice(0, 60)}…` : s);
const after = (b: Board, act: () => void, ticks: number) => { const had = b.text.length; act(); b.run(Math.round(ticks)); return b.text.slice(had); };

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
  hello(image) {
    const b = play(image, 1), bad = crashed(b); if (bad) return bad; if (b.text === "Hello, board!\n") return { ok: true, say: "Every byte waited for its turn." }; if (b.lost) return no(`${b.lost} ${b.lost === 1 ? "byte was" : "bytes were"} written while the line was busy, and got lost. What arrived is ${quote(b.text)}.`);
    return no(b.text ? `What arrived is ${quote(b.text)}. It should be ${quote("Hello, board!\n")}.` : "Nothing arrived.");
  },
  hex(image, roll) {
    const b = start(image); b.run(9000); if (b.text) return no(`No button was pressed yet, and ${quote(b.text)} arrived.`); let was = 0;
    for (let i = 0; i < 24; i++) { let v = was; while (v === was) v = Math.floor(roll() * 64); was = v; const got = after(b, () => b.happen({ button: v }), 3000 + roll() * 6000), want = `${v.toString(16).toUpperCase().padStart(2, "0")}\n`, bad = crashed(b); if (bad) return bad; if (got !== want) return no(`With ${bin(v)} on the buttons, ${got ? quote(got) : "nothing"} arrived. It should be ${quote(want)}.`); }
    return { ok: true, say: "Right for 24 changes, and silent in between." };
  },
  reverse(image, roll) {
    const b = start(image), word = (n: number) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz 0123456789"[Math.floor(roll() * 37)]).join("");
    for (const line of ["board", word(2 + Math.floor(roll() * 9)), "", word(32), "a", word(12 + Math.floor(roll() * 12)), word(31)]) { const got = after(b, () => b.type(bytes(`${line}\n`)), 600 * (line.length + 1) + 4000), want = `${[...line].reverse().join("")}\n`, bad = crashed(b); if (bad) return bad; if (got !== want) return no(`For ${quote(`${line}\n`)}, ${got ? quote(got) : "nothing"} came back. It should be ${quote(want)}.${b.lost ? " Some bytes got lost: read each one before the next comes in." : ""}`); }
    return { ok: true, say: "Seven lines, from none to 32 letters." };
  },
  orders(image, roll) {
    const b = start(image), pick = <T,>(l: T[]) => l[Math.floor(roll() * l.length)], digit = () => Math.floor(roll() * 8), list = ["on 3", `on ${digit()}`, `off ${digit()}`, "on 9", "hello", "on 33"];
    for (let i = 0; i < 18; i++) list.push(pick([`on ${digit()}`, `on ${digit()}`, `off ${digit()}`, pick(["on 8", "off 9", "on", "off", "", "on 33", "of 3", "onn 3", "on x", "off 12", "on3", "no 3"])])); let leds = 0;
    for (const o of list) { const m = /^(on|off) ([0-7])$/.exec(o); if (m) leds = m[1] === "on" ? leds | (1 << +m[2]) : leds & ~(1 << +m[2]); const got = after(b, () => b.type(bytes(`${o}\n`)), 600 * (o.length + 1) + 3000), want = m ? "ok\n" : "what?\n", bad = crashed(b); if (bad) return bad; if (got !== want) return no(`For ${quote(o)}, ${got ? quote(got) : "nothing"} came back. It should be ${quote(want)}.`); if (b.leds !== leds) return no(`After ${quote(o)} the LEDs show ${bin(b.leds)}. They should show ${bin(leds)}.`); }
    return { ok: true, say: `${list.length} orders, and it did what they said and nothing more.` };
  },
  packet(image, roll) {
    const b = start(image), byte = () => Math.floor(roll() * 256), noise = () => Array.from({ length: Math.floor(roll() * 5) }, byte).filter((v) => v !== 0x7e); let leds = 0;
    for (let i = 0; i < 22; i++) {
      const data = Array.from({ length: i === 3 ? 16 : i === 5 ? 1 : 1 + Math.floor(roll() * 16) }, byte); if (i % 4 === 2) data[data.length >> 1] = 0x7e; const sum = data.reduce((x, y) => x + y, 0) & 255, right = i < 2 || roll() < 0.65, end = right ? sum : (sum + 1 + Math.floor(roll() * 255)) & 255, all = [...noise(), 0x7e, data.length, ...data, end];
      const got = after(b, () => b.type(all), 600 * all.length + 2500), bad = crashed(b); if (bad) return bad; const how = `A packet of ${data.length} ${data.length === 1 ? "byte" : "bytes"} with ${right ? "the right" : "a wrong"} checksum${data.includes(0x7e) ? ", and 0x7E among the data," : ""}`;
      if (got !== (right ? "A" : "N")) return no(`${how} got ${got ? quote(got) : "no answer"}. It should be "${right ? "A" : "N"}".`); if (right) leds = data[0]; if (b.leds !== leds) return no(`${how} came in, and the LEDs show ${bin(b.leds)}. They should show ${bin(leds)}.`);
    }
    return { ok: true, say: "Twenty-two packets, with noise between them, and not one mistake." };
  },
  tick(image) {
    const b = play(image, 5), bad = crashed(b); if (bad) return bad; const o = others(b, 0x7e); if (o) return no(`After ${secs(o[0])} the LEDs showed ${bin(o[1])}. Only LEDs 0 and 7 should change.`); const slow = flips(b, 7); if (slow.length < 9) return no(slow.length ? "LED 7 stopped changing." : "LED 7 never changes any more.");
    for (let i = 1; i < slow.length; i++) { const gap = slow[i][0] - slow[i - 1][0]; if (gap < 23000 || gap > 24500) return no(`LED 7 took ${secs(gap)} to change. work() takes ${secs(23000)}, and it should stay as it is.`); }
    return steady(b, 0, TICKS / 10, 5) ?? { ok: true, say: "LED 0 keeps time, and the work goes on." };
  },
  press(image, roll) {
    const b = start(image); b.run(25_000); if (b.leds) return no(`Nothing was pressed yet, and the LEDs show ${bin(b.leds)}.`); let n = 0;
    for (let i = 0; i < 26; i++) { const mine = i < 2 || roll() < 0.65, bit = mine ? 1 : 2 << Math.floor(roll() * 5); b.happen({ button: bit }); b.run(100); b.happen({ button: 0 }); if (mine) n++; b.run(Math.round(200 + roll() * 14_000)); if (i % 3 === 2 || i === 25) { b.run(25_000); const bad = crashed(b); if (bad) return bad; if (b.leds !== n) return no(b.leds < n ? `Button 0 was pressed ${n} times, and the LEDs show ${b.leds}.` : `Button 0 was pressed ${n} times, and the LEDs show ${b.leds}. Do other buttons count too?`); } }
    return { ok: true, say: `All ${n} presses, and none of the other buttons.` };
  },
  queue(image, roll) {
    const b = start(image); let sent = ""; b.run(3000);
    for (let i = 0; i < 9; i++) { const len = i === 2 ? 40 : 3 + Math.floor(roll() * 38); let at = b.time + 50; for (let k = 0; k < len; k++) { const c = 97 + Math.floor(roll() * 26); sent += String.fromCharCode(c); b.happen({ receive: c }, Math.round(at)); at += 150 + roll() * 60; } b.run(Math.round(at - b.time + 14_000 + roll() * 9000)); const bad = crashed(b); if (bad) return bad; if (b.text !== sent) { const g = b.text; let k = 0; while (k < g.length && g[k] === sent[k]) k++; return no(b.lost ? `${b.lost} ${b.lost === 1 ? "letter" : "letters"} got lost: they weren't read before the next one came in.` : g.length < sent.length ? `${sent.length} letters came in, and ${g.length} went back. The first one that's missing or wrong is number ${k + 1}.` : `Letter number ${k + 1} is ${quote(g[k] ?? "")}. It should be ${quote(sent[k] ?? "")}.`); } }
    return { ok: true, say: `${sent.length} letters in nine bursts, and all of them went back in order.` };
  },
  torn(image) {      // a minute: two reads right after each other are split only a few times in it
    const b = start(image); b.run(60 * TICKS); const bad = crashed(b); if (bad) return bad; const lines = b.text.split("\n").slice(0, -1); if (lines.length < 500) return no(`Only ${lines.length} pairs were sent in a minute. It should go on sending them all the time.`); let was = -1, split = 0, first = "";
    for (const l of lines) { const m = /^(\d+) (\d+)$/.exec(l); if (!m) return no(`${quote(l)} isn't a pair such as "41 41".`); if (m[1] !== m[2]) { split++; first ||= l; } if (+m[1] < was) return no(`After ${was} steps came ${quote(l)}. It never goes back.`); was = +m[1]; }
    if (split) return no(`${split.toLocaleString("en")} of ${lines.length.toLocaleString("en")} pairs weren't equal. The first was ${quote(first)}.`); const real = Math.floor(b.time / (TICKS / 50)); return Math.abs(real - was) > 3 ? no(`After a minute it says ${was.toLocaleString("en")} steps. There were ${real.toLocaleString("en")}.`) : { ok: true, say: `${lines.length.toLocaleString("en")} pairs in a minute, all equal, and no step was lost.` };
  },
  talk(image) {
    const b = start(image), line = "All is well on board. Nothing to report.\n"; b.shown = []; const at: number[] = []; let had = 0; while (b.time < 5 * TICKS + 6000) { b.run(20); if (b.sent.length !== had) { if (Math.floor((b.sent.length - 1) / line.length) >= at.length) at.push(b.time); had = b.sent.length; } } const bad = crashed(b); if (bad) return bad;
    if (b.text !== line.repeat(11)) { const n = Math.floor(b.text.length / line.length); return no(line.repeat(n + 1).startsWith(b.text) ? `In five seconds the sentence came ${n} times. It should come 11 times: at once, and then every half second.` : b.lost ? `${b.lost} ${b.lost === 1 ? "byte was" : "bytes were"} written while the line was busy, and got lost.` : `What arrived isn't the sentence: ${quote(b.text.slice(0, 60))}.`); }
    for (let i = 0; i < 11; i++) if (Math.abs(at[i] - i * (TICKS / 2)) > 1500) return no(`The sentence came after ${secs(at[i])}. It should start at ${secs(i * (TICKS / 2))}.`);
    const f = flips(b, 0); if (f.length < 480) return no(`LED 0 changed ${f.length} times in five seconds. It should be about 500 times.`); for (let i = 1; i < f.length; i++) { const gap = f[i][0] - f[i - 1][0]; if (Math.abs(gap - 500) > 55) return no(`After ${secs(f[i - 1][0])} it took ${(gap / MS).toFixed(1)} milliseconds until LED 0 changed again. It should take 10.`); } return { ok: true, say: "Eleven sentences, and the LED never waited for one." };
  },
  crossing(image, roll) {
    const S = TICKS; let presses: number[] = [], want: [number, number][] = [], end = 0;
    do {      // until no press comes so close to a change that it could count either way
    presses = []; let t = 0.4 * S; for (let i = 0; i < 9; i++) { presses.push(Math.round(t)); t += (i === 0 ? 2.9 : i === 1 ? 14 : i === 2 ? 9.5 : 0.3 + roll() * 7) * S; }      // the third is served at once, and then it's quiet: a button that's still held isn't another press
    end = t + 14 * S; want = [[0, 4]]; let green = 0, k = 0;      // what a crossing does that follows the rules
    while (k < presses.length) { const go = Math.max(presses[k], green + 2 * S); while (k < presses.length && presses[k] <= go) k++; want.push([go, 2], [go + S, 9], [go + 4 * S, 1], [go + 5 * S, 4]); green = go + 5 * S; if (k < presses.length && presses[k] < green) { const first = k; while (k < presses.length && presses[k] < green) k++; k = Math.max(first, k - 1); } }
    } while (presses.some((p) => want.some(([w, v]) => w && (p !== w || v !== 2) && Math.abs(p - w) < 0.15 * S) || want.some(([w, v]) => v === 4 && Math.abs(p - w - 2 * S) < 0.15 * S)));
    const events: Event[] = presses.flatMap((p) => [{ at: p, button: 1 }, { at: Math.round(p + 0.1 * S), button: 0 }]);
    const b = play(image, end / S, events), bad = crashed(b); if (bad) return bad; const name = (v: number) => ({ 1: "red", 2: "amber", 4: "green", 9: "red and walk", 0: "nothing" })[v] ?? bin(v), got = b.shown!;
    for (let i = 0; i < want.length; i++) { const g = got[i], [at0, v] = want[i], when = i ? `At ${secs(at0)}` : "At the start"; if (!g) return no(`${when} it should change to ${name(v)}. It stayed ${name(b.leds)}.`); if (g[1] !== v) return no(`After ${secs(g[0])} it showed ${name(g[1])}. ${when} it should be ${name(v)}${i ? "" : ", and nothing before that"}.`); if (Math.abs(g[0] - at0) > 1000) return no(`It changed to ${name(v)} after ${secs(g[0])}. It should be after ${secs(at0)}.`); }
    return got.length > want.length ? no(`After ${secs(got[want.length][0])} it changed to ${name(got[want.length][1])}, and nobody had pressed.`) : { ok: true, say: `${presses.length} presses, and everybody got across.` };
  },
  dimmer(image, roll) {
    const b = start(image); b.shown = []; b.run(3000); if (b.leds) return no("It should start off."); const list = [5, 9, 0, 1, ...Array.from({ length: 6 }, () => Math.floor(roll() * 10))]; let on = 0;
    for (const [i, d] of list.entries()) {
      const other = i % 3 === 2; b.type(bytes(String(d))); b.run(1500); if (other) b.type(bytes("x\n")); const from = b.time, before = b.shown.length; let was = b.leds & 1, since = from, lit = 0, longest = 0, up = -1; b.run(12_000); const bad = crashed(b); if (bad) return bad;
      for (const [t, v] of b.shown.slice(before)) { if (v & 0xfe) return no(`Only LED 0 should ever be on. After ${secs(t)} the LEDs showed ${bin(v)}.`); if (was) lit += t - since; else if (v & 1) { if (up >= 0) longest = Math.max(longest, t - up); up = t; } was = v & 1; since = t; } if (was) lit += b.time - since; on = lit / (b.time - from);
      if (Math.abs(on - d / 10) > 0.03) return no(`After "${d}"${other ? ', "x" and a new line' : ""} LED 0 is lit ${Math.round(on * 100)}% of the time. It should be ${d * 10}%.`); if (longest > 540) return no(`At "${d}" one cycle took ${(longest / MS).toFixed(1)} milliseconds. Ten is the most.`);
    }
    return { ok: true, say: `${list.length} digits, each as bright as it should be.` };
  },
  seconds(image) {
    const b = start(image), at: number[] = []; let had = 0; while (b.time < 72.5 * TICKS) { b.run(25); if (b.sent.length !== had) { for (let i = had; i < b.sent.length; i++) if (!i || b.sent[i - 1] === 10) at.push(b.time); had = b.sent.length; } } const bad = crashed(b); if (bad) return bad; const lines = b.text.split("\n").slice(0, -1); if (!lines.length) return no("Nothing arrived.");
    for (const [i, l] of lines.entries()) { const s = i + 1, want = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, late = at[i] - 40 - s * TICKS; if (l !== want) return no(`Line ${s} is ${quote(l)}. It should be ${quote(want)}.`); if (Math.abs(late) > 250) return no(`${quote(want)} left ${(Math.abs(late) / MS).toFixed(1)} milliseconds too ${late > 0 ? "late" : "early"}. Two is the most.`); }
    return lines.length === 72 ? { ok: true, say: "Seventy-two seconds, and still on time." } : no(`${lines.length} lines in 72 seconds.`);
  },
  wires(image, roll) {
    const b = start(image); b.shown = []; b.run(2000); if (b.shown.some(([, v]) => v)) return no("All three should start off.");
    for (const byte of [0xa5, 0x01, 0x80, 0xff, 0, ...Array.from({ length: 12 }, () => Math.floor(roll() * 256))]) {
      const before = b.shown.length, prev = b.leds; b.type([byte]); b.run(4000); const bad = crashed(b); if (bad) return bad; const name = `0x${byte.toString(16).toUpperCase().padStart(2, "0")}`; let was = prev, got = 0, n = 0, chosen = false;
      for (const [, v] of b.shown.slice(before)) {
        if (v & 0xf8) return no(`Only LEDs 0 to 2 should be used. They showed ${bin(v)}.`); const rise = v & 1 && !(was & 1); if (v & 1 && was & 1 && (v ^ was) & 2) return no(`For ${name} the data changed while the clock was on.`); if (rise && (v ^ was) & 2) return no(`For ${name} the data and the clock changed at the same moment. The data has to be there first.`);
        if ((v ^ was) & 4 && (v | was) & 1) return no("LED 2 changed while the clock was on."); if (rise && !(v & 4)) return no("The clock went on while LED 2 was off."); if (v & 4) chosen = true; if (rise) { got = (got << 1) | ((v >> 1) & 1); n++; } was = v;
      }
      if (!chosen) return no(`${name} came in, and LED 2 never went on.`); if (n !== 8) return no(`For ${name} the clock went on ${n} times. It should be 8.`); if (got !== byte) return no(`${name} came in, and 0x${got.toString(16).toUpperCase().padStart(2, "0")} went out.${got === parseInt([...byte.toString(2).padStart(8, "0")].reverse().join(""), 2) ? " That's the lowest bit first." : ""}`); if (b.leds & 5) return no("At the end the clock and LED 2 should be off.");
    }
    return { ok: true, say: "Seventeen bytes, and whoever listens got every one." };
  },
  pause(image) {
    const b = play(image, 9), bad = crashed(b); if (bad) return bad; const o = others(b, 0xfc); if (o) return no(`After ${secs(o[0])} the LEDs showed ${bin(o[1])}. Only LEDs 0 and 1 should ever be on.`);
    return steady(b, 0, TICKS * 0.3, 9) ?? steady(b, 1, TICKS * 0.7, 9) ?? { ok: true, say: "Two programs, and neither knows about the other." };
  },
  turns(image) {
    const b = play(image, 8), bad = crashed(b); if (bad) return bad; const wrong = b.shown!.find(([, v]) => v & 0x80); if (wrong) return no(`After ${secs(wrong[0])} LED 7 came on: a program found that its numbers had changed.`); const o = others(b, 0x7c); if (o) return no(`After ${secs(o[0])} the LEDs showed ${bin(o[1])}. Only LEDs 0 and 1 should change.`);
    const one = flips(b, 0), two = flips(b, 1); if (one.length < 12 || two.length < 12) return no(`In 8 seconds LED 0 changed ${one.length} times, and LED 1 ${two.length} times. Both programs should get on.`); if (Math.max(one.length, two.length) > 1.25 * Math.min(one.length, two.length)) return no(`LED 0 changed ${one.length} times, and LED 1 ${two.length} times. Both should get the same share.`);
    for (const [bit, f] of [[0, one], [1, two]] as const) for (let i = 1; i < f.length; i++) if (f[i][0] - f[i - 1][0] > 1.2 * TICKS) return no(`LED ${bit} stood still for ${secs(f[i][0] - f[i - 1][0])}. Take turns more often.`); if (b.interrupts < 8 * 20) return no(`The CPU changed hands ${b.interrupts} times in 8 seconds. It should be about every 20 milliseconds.`); return { ok: true, say: `${b.interrupts} times the CPU was taken away from a program, and none of them noticed.` };
  },
};
/** `seed`: other moments every time, so a program can't be written for one test. */
export function judge(id: string, image: Image, seed: number): Verdict { if (!taskById(id)) throw new Error(`no task ${id}`); return HOW[id](image, dice(seed)); }
export const JUDGED = Object.keys(HOW);
