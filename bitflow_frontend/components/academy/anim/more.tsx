"use client";
/**
 * components/academy/anim/more.tsx — the second batch of 2D animations, one more for chapters that
 * had few: reading a smooth signal, negating in two's complement, fixing a Hamming error, a ripple
 * adder settling, truth table to SOP, grouping on a K-map, the prime implicant chart, and a decoder
 * used as a DEMUX. Then the third batch: hex by grouping, a universal shift register, and where each
 * lookahead carry comes from. The logic lives in lib/academy/anim.ts and lib/studio/logic-min.ts.
 */

import { type KeyboardEvent, useMemo, useState } from "react";
import {
  HAMMING_GROUPS, KMAP_TOUR, UNIVERSAL_DEMO, groupBits, hexToGroups, lookahead, universalNext, KMAP_TOUR_ONES, LEVEL, groupVerdict, asSigned, decoderOut, hammingCheck, hammingEncode, negateSteps, reads, rippleTrace,
  signedWeights, waveSamples,
} from "@/lib/academy/anim";
import { type Cell, covers, kmapLayout, minimizationSteps, sopText, termPattern } from "@/lib/studio/logic-min";
import { AnimCard, BAD, Caption, Controls, FADE, INK, LINE, OFF, ON, WARN, chip, useSteps } from "./Player";

const bin = (v: number, w: number) => v.toString(2).padStart(w, "0");
const field = "w-20 px-2 py-1 rounded border border-rim/60 bg-void text-[14px] text-bright tabular-nums";
const cellBox = "w-8 h-9 rounded border flex items-center justify-center font-mono text-[16px] transition-[background-color,border-color,color] duration-200 ease-out";
/** A number with a real minus sign, as the chapters print them. */
const minus = (v: number) => (v < 0 ? `−${-v}` : `${v}`);
const onKey = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } };

// ── What Is Digital?: reading a smooth signal ─────────────────────────────────
export function ThresholdRead() {
  const [shape, setShape] = useState<"slow" | "fast">("slow");
  const v = useMemo(() => waveSamples(shape), [shape]);
  const s = useSteps(v.length, shape, 450);
  const X = (i: number) => 34 + (i * 276) / (v.length - 1), Y = (x: number) => 140 - (x / 4) * 120;
  const now = v[s.step], bit = reads(now), last = s.step === v.length - 1;
  const gaps = v.filter((x) => reads(x) === null).length;
  const hi = LEVEL.inHigh.toFixed(1), lo = LEVEL.inLow.toFixed(1);
  return (
    <AnimCard title="Turning a smooth voltage into bits" hint="A gate looks at the voltage and reads it as 1 above one level and 0 below another. Step along the signal.">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(shape === "slow")} aria-pressed={shape === "slow"} onClick={() => setShape("slow")}>Slow changes</button>
        <button type="button" className={chip(shape === "fast")} aria-pressed={shape === "fast"} onClick={() => setShape("fast")}>Sharp edges</button>
      </div>
      <svg viewBox="0 0 320 172" className="w-full max-w-[460px] h-auto" role="img" aria-label={`Sample ${s.step + 1}: ${now.toFixed(2)} volts, ${bit === null ? "unreadable" : `reads ${bit}`}`}>
        <rect x={34} y={Y(4)} width={276} height={Y(LEVEL.inHigh) - Y(4)} fill={ON} opacity={0.07} />
        <rect x={34} y={Y(LEVEL.inHigh)} width={276} height={Y(LEVEL.inLow) - Y(LEVEL.inHigh)} fill={WARN} opacity={0.12} />
        <rect x={34} y={Y(LEVEL.inLow)} width={276} height={Y(0) - Y(LEVEL.inLow)} fill={LINE} opacity={0.12} />
        <text x={30} y={Y(3)} textAnchor="end" fontSize={10} fill={INK}>1</text>
        <text x={30} y={Y(1.45)} textAnchor="end" fontSize={10} fill={WARN}>?</text>
        <text x={30} y={Y(0.35)} textAnchor="end" fontSize={10} fill={INK}>0</text>
        <text x={312} y={Y(LEVEL.inHigh) - 3} textAnchor="end" fontSize={9} fill={LINE}>{hi} V</text>
        <text x={312} y={Y(LEVEL.inLow) + 10} textAnchor="end" fontSize={9} fill={LINE}>{lo} V</text>
        <polyline points={v.map((x, i) => `${X(i)},${Y(x)}`).join(" ")} fill="none" stroke={LINE} strokeWidth={1.5} strokeDasharray="3 3" />
        {v.slice(0, s.step + 1).map((x, i) => {
          const r = reads(x), col = r === null ? WARN : r ? ON : INK;
          return (
            <g key={`${shape}${i}`} className="anim-in">
              <circle cx={X(i)} cy={Y(x)} r={i === s.step ? 5 : 3.5} fill={col} />
              <text x={X(i)} y={164} textAnchor="middle" fontSize={11} fontWeight={700} fill={col}>{r === null ? "?" : r}</text>
            </g>
          );
        })}
      </svg>
      <Controls s={s} />
      <Caption>
        {last
          ? gaps
            ? `${gaps} of ${v.length} samples fell between ${lo} V and ${hi} V, where a gate makes no promise. That's why digital signals switch quickly: the less time they spend in the gap, the fewer readings go wrong.`
            : `The same swing with sharp edges never sits in the gap, so every sample reads cleanly as 0 or 1.`
          : bit === null
            ? `${now.toFixed(2)} V is between ${lo} V and ${hi} V. A gate could read this as either, so we can't count on it.`
            : `${now.toFixed(2)} V is ${bit ? `above ${hi} V` : `below ${lo} V`}, so it reads as ${bit}. Nearby values read the same, which is what makes digital robust.`}
      </Caption>
    </AnimCard>
  );
}

// ── Binary Arithmetic: negating in two's complement ───────────────────────────
export function TwosNegate() {
  const [raw, setRaw] = useState("104");
  const v = Math.max(-128, Math.min(127, Math.trunc(Number(raw)) || 0));
  const w = 8, n = negateSteps(v, w), s = useSteps(4, v, 1300), weights = signedWeights(w);
  const rows: [string, number, boolean][] = [["Start", n.bits, true], ["Invert", n.inverted, s.step >= 1], ["Add 1", n.result, s.step >= 2]];
  const changed = n.inverted ^ n.result;   // the bits the +1 touched: the trailing 1s and the first 0
  const value = asSigned(n.result, w);
  return (
    <AnimCard title="Negating a number: invert, then add 1" hint="Pick any number from −128 to 127 and step through making its negative.">
      <label className="flex items-center gap-2 text-[14px] text-ghost">
        Number <input type="text" inputMode="numeric" className={field} value={raw} onChange={(e) => setRaw(e.target.value.replace(/[^0-9-]/g, "").slice(0, 4))} />
      </label>
      <div className="space-y-1.5 overflow-x-auto">
        <div className="flex gap-1 items-center"><span className="w-14 shrink-0" />
          {weights.map((wt) => <span key={wt} className={`w-8 text-center text-[11px] tabular-nums transition-colors duration-200 ${s.step === 3 ? (wt < 0 ? "text-warn" : "text-ghost") : "text-dim"}`}>{wt}</span>)}
        </div>
        {rows.map(([label, bits, show], r) => (
          <div key={label} className={`flex gap-1 items-center transition-opacity duration-200 ${show ? "opacity-100" : "opacity-0"}`} aria-hidden={!show}>
            <span className="w-14 shrink-0 text-[12px] text-dim">{label}</span>
            {Array.from({ length: w }, (_, i) => {
              const bit = (bits >> (w - 1 - i)) & 1, mask = 1 << (w - 1 - i);
              const hot = (r === 1 && s.step === 1) || (r === 2 && s.step === 2 && changed & mask) || (r === 2 && s.step === 3 && bit);
              return <span key={i} className={`${cellBox} ${hot ? "border-info bg-info/20 text-bright" : bit ? "border-rim text-pale" : "border-rim/40 text-dim"}`}>{bit}</span>;
            })}
          </div>
        ))}
      </div>
      <Controls s={s} />
      <Caption>
        {s.step === 0 ? `${minus(v)} in 8 bits is ${bin(n.bits, 8).replace(/(\d{4})/, "$1 ")}.`
          : s.step === 1 ? `Flip every bit: ${bin(n.inverted, 8).replace(/(\d{4})/, "$1 ")}. This alone is the 1's complement, which is one less than the answer.`
          : s.step === 2 ? `Add 1. The carry turns the 1s on the right into 0s and stops at the first 0, giving ${bin(n.result, 8).replace(/(\d{4})/, "$1 ")}.`
          : n.stuck ? `Check with the weights: this is still −128. 8 bits can't hold +128, so −128 is the one number with no positive partner.`
          : `Check with the weights, the top one negative: ${weights.filter((_, i) => (n.result >> (w - 1 - i)) & 1).map(minus).join(" + ") || "0"} = ${minus(value)}, the negative of ${minus(v)}.`}
      </Caption>
    </AnimCard>
  );
}

// ── Codes: finding and fixing a flipped bit with Hamming(7,4) ─────────────────
const ROLES = ["p1", "p2", "d1", "p4", "d2", "d3", "d4"];
export function HammingFix() {
  const [data, setData] = useState([1, 0, 1, 1]);
  const [error, setError] = useState(5);
  const sent = hammingEncode(data), got = sent.map((b, i) => (i + 1 === error ? b ^ 1 : b)), chk = hammingCheck(got);
  const s = useSteps(6, `${data.join("")}${error}`, 1500);
  const group = s.step === 2 ? 1 : s.step === 3 ? 2 : s.step === 4 ? 4 : 0;
  const word = s.step === 0 ? sent : got;
  const ones = (p: 1 | 2 | 4) => HAMMING_GROUPS[p].filter((q) => got[q - 1]).length;
  const line = (p: 1 | 2 | 4) => `c${p} checks positions ${HAMMING_GROUPS[p].join(", ")}: ${HAMMING_GROUPS[p].map((q) => got[q - 1]).join(", ")} has ${ones(p)} ${ones(p) === 1 ? "one" : "ones"}, so c${p} = ${ones(p) % 2}.`;
  return (
    <AnimCard title="Hamming code: find the bad bit, then flip it back" hint="Choose four data bits and which bit gets hit on the way. The three checks point at it.">
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-ghost">
        <span className="flex items-center gap-1">Data
          {data.map((b, i) => <button key={i} type="button" className={chip(!!b)} aria-label={`d${i + 1} is ${b}`} onClick={() => setData(data.map((x, j) => (j === i ? x ^ 1 : x)))}>{b}</button>)}
        </span>
        <span className="flex flex-wrap items-center gap-1">Flip
          {[0, 1, 2, 3, 4, 5, 6, 7].map((p) => <button key={p} type="button" className={chip(error === p)} aria-pressed={error === p} onClick={() => setError(p)}>{p ? `bit ${p}` : "none"}</button>)}
        </span>
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {word.map((b, i) => {
          const pos = i + 1, inGroup = group && (HAMMING_GROUPS[group as 1 | 2 | 4] as readonly number[]).includes(pos);
          const fixed = s.step === 5 && pos === chk.position;
          return (
            <div key={i} className="flex flex-col items-center gap-0.5">
              <span className="text-[11px] text-dim tabular-nums">{pos}</span>
              <span className={`${cellBox} ${fixed ? "border-phosphor bg-phosphor/20 text-phosphor" : inGroup ? "border-info bg-info/20 text-bright" : "border-rim/50 text-pale"}`}>{fixed ? b ^ 1 : b}</span>
              <span className={`text-[11px] ${ROLES[i].startsWith("p") ? "text-warn" : "text-ghost"}`}>{ROLES[i]}</span>
            </div>
          );
        })}
      </div>
      <Controls s={s} />
      <Caption>
        {s.step === 0 ? `Data ${data.join("")} goes in positions 3, 5, 6 and 7. Each parity bit makes its group even, so the sender transmits ${sent.join("")}.`
          : s.step === 1 ? (error ? `On the way, bit ${error} flips. The receiver gets ${got.join("")} and doesn't know which bit changed.` : `Nothing flips this time. The receiver gets ${got.join("")}.`)
          : s.step <= 4 ? line(group as 1 | 2 | 4)
          : chk.position ? `c4c2c1 = ${chk.c4}${chk.c2}${chk.c1}, which is ${chk.position}. Flip bit ${chk.position} back, and the word is ${sent.join("")} again.`
          : "c4c2c1 = 000: every check is even, so no single bit was flipped."}
      </Caption>
    </AnimCard>
  );
}

// ── Adders: watching a ripple-carry adder settle ──────────────────────────────
export function RippleStages() {
  const [a, setA] = useState(7);
  const [b, setB] = useState(1);
  const w = 4, A = a & 15, B = b & 15, trace = useMemo(() => rippleTrace(A, B, w), [A, B]);
  const s = useSteps(w + 1, `${A},${B}`, 1100), t = s.step, now = trace[t];
  const right = (A + B) & 15, settledAt = trace.findIndex((x, i) => trace.slice(i).every((y) => y.sum === right && y.cout === trace[w].cout));
  const ok = now.sum === right && now.cout === trace[w].cout;
  return (
    <AnimCard title="Four full adders, one carry delay at a time" hint="The carry starts at the right and passes left through each adder. Watch the sum before it gets there.">
      <div className="flex flex-wrap gap-3 text-[14px] text-ghost">
        <label className="flex items-center gap-1.5">A <input type="number" className={field} min={0} max={15} value={A} onChange={(e) => setA(Math.max(0, Math.floor(+e.target.value) || 0))} /></label>
        <label className="flex items-center gap-1.5">B <input type="number" className={field} min={0} max={15} value={B} onChange={(e) => setB(Math.max(0, Math.floor(+e.target.value) || 0))} /></label>
      </div>
      <svg viewBox="0 0 330 150" className="w-full max-w-[480px] h-auto" role="img" aria-label={`After ${t} carry delays the adder shows ${bin(now.sum, 4)}`}>
        {[3, 2, 1, 0].map((i, k) => {
          const x = 22 + k * 76, cin = now.carries[i], cout = now.carries[i + 1], final = i <= t;
          return (
            <g key={i}>
              <text x={x + 26} y={14} textAnchor="middle" fontSize={11} fill={INK}>a{i}={(A >> i) & 1} b{i}={(B >> i) & 1}</text>
              <rect x={x} y={24} width={52} height={52} rx={6} fill="none" stroke={final ? ON : LINE} strokeWidth={1.5} style={{ transition: FADE }} />
              <text x={x + 26} y={55} textAnchor="middle" fontSize={12} fill={INK}>FA{i}</text>
              <line x1={x + 52} y1={50} x2={x + 76} y2={50} stroke={cin ? WARN : OFF} strokeWidth={2.5} style={{ transition: FADE }} />
              {k === 0 && <line x1={x - 18} y1={50} x2={x} y2={50} stroke={cout ? WARN : OFF} strokeWidth={2.5} style={{ transition: FADE }} />}
              <text x={x + 64} y={44} textAnchor="middle" fontSize={10} fill={cin ? WARN : LINE}>c{i}</text>
              <line x1={x + 26} y1={76} x2={x + 26} y2={98} stroke={LINE} />
              <text x={x + 26} y={116} textAnchor="middle" fontSize={18} fontWeight={700} fill={ok ? ON : WARN} style={{ transition: FADE }}>{(now.sum >> i) & 1}</text>
            </g>
          );
        })}
        <text x={4} y={44} fontSize={10} fill={now.cout ? WARN : LINE}>out</text>
        <text x={165} y={142} textAnchor="middle" fontSize={12} fill={ok ? ON : WARN}>sum {now.cout}{bin(now.sum, 4)} = {now.sum + 16 * now.cout}{ok ? "" : ", not yet right"}</text>
      </svg>
      <Controls s={s} />
      <Caption>
        {t === 0 ? `New inputs, ${A} + ${B}. Every carry still says 0, so the adder shows ${now.sum + 16 * now.cout}${ok ? ", which happens to be right already" : ""}.`
          : t < w ? `After ${t} carry ${t === 1 ? "delay" : "delays"}, the first ${t} ${t === 1 ? "carry has" : "carries have"} arrived. The adder shows ${now.sum + 16 * now.cout}${ok ? ", which is right" : ", which is wrong"}.`
          : `After ${w} delays the carry out is final too, and the answer is ${A + B}. The sum bits only needed ${w - 1} carry delays plus the adder's own sum delay, which is the formula below. ${settledAt > 0 ? `This time it was right from delay ${settledAt}` : "This time it was right all along"}, but the circuit can't tell, so it always allows for the worst case.`}
      </Caption>
    </AnimCard>
  );
}

// ── Boolean Algebra: from a truth table to a sum of minterms ──────────────────
export function TruthToSop() {
  const [ones, setOnes] = useState([1, 2, 6]);
  const names = ["A", "B", "C"], list = [...ones].sort((x, y) => x - y);
  const s = useSteps(list.length + 1, list.join(), 1000), used = list.slice(0, s.step);
  const term = (m: number) => sopText([{ value: m, mask: 0 }], names, "math");
  const toggle = (m: number) => setOnes(ones.includes(m) ? ones.filter((x) => x !== m) : [...ones, m]);
  return (
    <AnimCard title="From a truth table to an expression" hint="Click F on any row to set it to 1 or 0, then play: each row where F = 1 adds its minterm.">
      <div className="overflow-x-auto">
        <table className="font-mono text-[14px] border-collapse">
          <thead><tr className="text-[12px] text-dim">{["Row", "A", "B", "C", "F", "Minterm"].map((h) => <th key={h} className="px-2 py-1 font-normal text-left">{h}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: 8 }, (_, m) => {
              const f = ones.includes(m), hot = list[s.step - 1] === m, done = used.includes(m);
              return (
                <tr key={m} className={`transition-colors duration-200 ${hot ? "bg-info/15" : ""}`}>
                  <td className="px-2 py-0.5 text-dim">{m}</td>
                  {[2, 1, 0].map((bit) => <td key={bit} className="px-2 py-0.5 text-pale">{(m >> bit) & 1}</td>)}
                  <td className="px-1 py-0.5"><button type="button" className={chip(f)} aria-label={`Row ${m}: F is ${f ? 1 : 0}`} onClick={() => toggle(m)}>{f ? 1 : 0}</button></td>
                  <td className={`px-2 py-0.5 transition-colors duration-200 ${done ? "text-phosphor" : f ? "text-ghost" : "text-dim"}`}>{term(m)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[15px] text-bright min-h-[1.5em]">F = {used.length ? used.map(term).join(" + ") : "…"}</p>
      <Controls s={s} />
      <Caption>
        {!list.length ? "F is 0 on every row, so F = 0. Click a row's F to make it 1."
          : s.step === 0 ? `F is 1 on rows ${list.join(", ")}. Each of those rows has a minterm: an AND of all three letters that is 1 on that row only.`
          : s.step < list.length ? `Row ${list[s.step - 1]} is ${bin(list[s.step - 1], 3)}, so its minterm is ${term(list[s.step - 1])}: a letter is inverted where its bit is 0.`
          : <>OR the minterms together: F = Σm({list.join(", ")}). It&apos;s always correct, but rarely the shortest. The algebra below, or a K-map, makes it smaller.</>}
      </Caption>
    </AnimCard>
  );
}

// ── Karnaugh Maps: is this a valid group? ─────────────────────────────────────
export function KmapGroup() {
  const names = ["a", "b", "c", "d"], k = kmapLayout(names), ones = KMAP_TOUR_ONES;
  const s = useSteps(KMAP_TOUR.length, 0, 2200);
  const [own, setOwn] = useState<{ step: number; cells: number[] } | null>(null);
  const picked = own && own.step === s.step ? own.cells : KMAP_TOUR[s.step].cells;   // stepping drops your own pick
  const toggle = (m: number) => setOwn({ step: s.step, cells: picked.includes(m) ? picked.filter((x) => x !== m) : [...picked, m].sort((x, y) => x - y) });
  const v = groupVerdict(picked, ones, 4), C = 46, X0 = 58, Y0 = 40;
  const termOf = (t: { value: number; mask: number }) => sopText([t], names, "math");
  const colour = v.ok ? (v.bigger ? WARN : ON) : BAD;
  return (
    <AnimCard title="Is it a valid group?" hint="This map is F = c' + d'. Play tours some groups, good and bad, or click cells to try your own.">
      <svg viewBox="0 0 250 236" className="w-full max-w-[340px] h-auto" aria-label="Four-variable K-map">
        <text x={X0 - 8} y={Y0 - 8} textAnchor="end" fontSize={11} fill={LINE}>ab \ cd</text>
        {k.cols.map((c, j) => <text key={c} x={X0 + j * C + C / 2} y={Y0 - 8} textAnchor="middle" fontSize={11} fill={INK}>{bin(c, 2)}</text>)}
        {k.rows.map((r, i) => <text key={r} x={X0 - 8} y={Y0 + i * C + C / 2 + 4} textAnchor="end" fontSize={11} fill={INK}>{bin(r, 2)}</text>)}
        {k.rows.map((_, i) => k.cols.map((_, j) => {
          const m = k.minterm(i, j), one = ones.includes(m), on = picked.includes(m);
          return (
            <g key={m} role="button" tabIndex={0} aria-label={`Cell ${m}, ${one ? "1" : "0"}${on ? ", in the group" : ""}`} aria-pressed={on}
               className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-phosphor" onClick={() => toggle(m)} onKeyDown={onKey(() => toggle(m))}>
              <rect x={X0 + j * C + 2} y={Y0 + i * C + 2} width={C - 4} height={C - 4} rx={8} fill={on ? colour : "transparent"} fillOpacity={0.22}
                    stroke={on ? colour : LINE} strokeOpacity={on ? 1 : 0.5} strokeWidth={on ? 2 : 1} style={{ transition: FADE }} />
              <text x={X0 + j * C + C / 2} y={Y0 + i * C + C / 2 + 6} textAnchor="middle" fontSize={17} fontWeight={one ? 700 : 400} fill={one ? "#fff" : OFF}>{one ? 1 : 0}</text>
              <text x={X0 + j * C + C - 6} y={Y0 + i * C + 12} textAnchor="end" fontSize={8} fill={LINE}>{m}</text>
            </g>
          );
        }))}
      </svg>
      <Controls s={s} />
      <Caption>
        <strong className="text-bright">{own && own.step === s.step ? "Your group" : KMAP_TOUR[s.step].label}</strong>{picked.length ? `, cells ${picked.join(", ")}` : ""}.{" "}
        {v.ok
          ? <>A valid group: it gives <strong className="text-bright">{termOf(v.term)}</strong>.{v.bigger ? ` But it fits inside a bigger group, ${termOf(v.bigger)}, so it isn't as big as it could be. Bigger groups mean shorter terms.` : " It can't get any bigger, so it's a prime implicant."}</>
          : v.why === "empty" ? "Click cells to make a group."
          : v.why === "zero" ? `Cell ${v.zero} holds a 0. A group for F may only hold 1s.`
          : v.why === "size" ? `${picked.length} cells can't be a group: the size must be 1, 2, 4, 8 or 16, because each variable that drops out halves it.`
          : `${picked.length} is a fine size, but these cells aren't one rectangle, even wrapping round the edges. No single term covers exactly them.`}
      </Caption>
    </AnimCard>
  );
}

// ── Quine-McCluskey: the prime implicant chart ────────────────────────────────
function parseList(src: string): number[] | string {
  const out = src.split(/[\s,]+/).filter(Boolean).map(Number);
  if (out.some((x) => !Number.isInteger(x) || x < 0 || x > 15)) return "Use whole numbers from 0 to 15.";
  return [...new Set(out)].sort((a, b) => a - b);
}

export function QmChart() {
  const [src, setSrc] = useState("0, 1, 2, 5, 6, 7, 8, 9, 10, 14");
  const names = ["a", "b", "c", "d"], list = parseList(src), key = typeof list === "string" ? "" : list.join();
  const st = useMemo(() => {
    const ones = key ? key.split(",").map(Number) : [];
    return minimizationSteps(4, Array.from({ length: 16 }, (_, m) => (ones.includes(m) ? 1 : 0) as Cell));
  }, [key]);
  const s = useSteps(st.steps.length + 1, key, 1600), picked = st.steps.slice(0, s.step), now = st.steps[s.step - 1];
  const covered = new Set(picked.flatMap((g) => g.minterms));
  const same = (p: { value: number; mask: number }, q: { value: number; mask: number }) => p.value === q.value && p.mask === q.mask;
  const witness = now?.essential ? now.fresh.find((m) => st.primes.filter((p) => covers(p, m)).length === 1) : undefined;
  const termOf = (t: { value: number; mask: number }) => sopText([t], names, "math");
  return (
    <AnimCard title="The prime implicant chart" hint="One row per prime implicant, one column per minterm. Pick the essential rows first, then cover what's left as cheaply as you can.">
      <label className="block text-[14px] text-ghost">
        Minterms
        <input className="mt-1 w-full px-2 py-1 rounded border border-rim/60 bg-void font-mono text-[14px] text-bright" value={src} spellCheck={false} onChange={(e) => setSrc(e.target.value)} />
      </label>
      {typeof list === "string" && <p className="text-[13px] text-warn">{list}</p>}
      {st.targets.length > 0 && (
        <div className="overflow-x-auto">
          <table className="font-mono text-[13px] border-collapse">
            <thead>
              <tr>
                <th className="px-2 py-1 text-left font-normal text-[12px] text-dim">Prime</th>
                {st.targets.map((m) => <th key={m} className={`w-8 px-1 py-1 font-normal tabular-nums transition-colors duration-200 ${m === witness ? "text-warn font-bold" : covered.has(m) ? "text-dim line-through" : "text-ghost"}`}>{m}</th>)}
              </tr>
            </thead>
            <tbody>
              {st.primes.map((p) => {
                const chosen = picked.some((g) => same(g.term, p)), hot = now && same(now.term, p);
                return (
                  <tr key={`${p.value},${p.mask}`} className={`transition-colors duration-200 ${hot ? "bg-info/15" : ""}`}>
                    <td className={`px-2 py-0.5 whitespace-nowrap ${chosen ? "text-phosphor font-bold" : "text-pale"}`}>{termPattern(p, 4)} <span className="text-[12px] font-sans">{termOf(p)}</span></td>
                    {st.targets.map((m) => <td key={m} className={`text-center ${covered.has(m) ? "bg-phosphor/10" : ""} ${covers(p, m) ? (chosen ? "text-phosphor" : "text-pale") : ""}`}>{covers(p, m) ? "×" : ""}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Controls s={s} />
      <Caption>
        {!st.targets.length ? "Type some minterms to build the chart."
          : s.step === 0 ? `${st.primes.length} prime implicants for ${st.targets.length} minterms. An × means the row covers that column. Look for a column with only one ×.`
          : <>{witness !== undefined ? `Column ${witness} has only one ×, in row ${termOf(now.term)}, so that prime is essential: every answer needs it.` : `No column left has a single ×, so pick the cheapest row that covers what's left: ${termOf(now.term)}.`}
              {" "}It covers {now.minterms.filter((m) => st.targets.includes(m)).join(", ")}, now shaded.
              {s.step === st.steps.length ? <> Every column is covered: <strong className="text-bright">F = {sopText(st.steps.map((g) => g.term), names, "math")}</strong>.</> : ""}</>}
      </Caption>
    </AnimCard>
  );
}

// ── Combinational: a decoder, and the same chip as a DEMUX ────────────────────
export function DecoderDemux() {
  const [mode, setMode] = useState<"decoder" | "demux">("decoder");
  const [gate, setGate] = useState(1);
  const s = useSteps(8, mode, 900), code = s.step, out = decoderOut(code, 3, gate);
  const setBit = (bit: number) => s.set(code ^ (1 << bit));
  const gateName = mode === "decoder" ? "Enable" : "Data D";
  return (
    <AnimCard title="A 3-to-8 decoder, and the same chip as a DEMUX" hint="Three select bits pick one of eight outputs. As a decoder the picked output goes to 1; as a DEMUX it carries the data bit.">
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-ghost">
        <span className="flex gap-1.5">
          <button type="button" className={chip(mode === "decoder")} aria-pressed={mode === "decoder"} onClick={() => setMode("decoder")}>Decoder</button>
          <button type="button" className={chip(mode === "demux")} aria-pressed={mode === "demux"} onClick={() => setMode("demux")}>DEMUX</button>
        </span>
        <span className="flex items-center gap-1">Select
          {[2, 1, 0].map((bit) => <button key={bit} type="button" className={chip(!!((code >> bit) & 1))} aria-label={`S${bit} is ${(code >> bit) & 1}`} onClick={() => setBit(bit)}>S{bit}={(code >> bit) & 1}</button>)}
        </span>
        <button type="button" className={chip(!!gate)} aria-label={`${gateName} is ${gate}`} onClick={() => setGate(gate ^ 1)}>{gateName}={gate}</button>
      </div>
      <svg viewBox="0 0 300 200" className="w-full max-w-[420px] h-auto" role="img" aria-label={`Select ${bin(code, 3)}: ${out[code] ? `Y${code} is 1` : "every output is 0"}`}>
        {[2, 1, 0].map((bit, i) => {
          const v = (code >> bit) & 1;
          return (
            <g key={bit}>
              <line x1={20} y1={50 + i * 30} x2={110} y2={50 + i * 30} stroke={v ? ON : OFF} strokeWidth={2.5} style={{ transition: FADE }} />
              <text x={16} y={54 + i * 30} textAnchor="end" fontSize={11} fill={INK}>S{bit}</text>
            </g>
          );
        })}
        <line x1={150} y1={190} x2={150} y2={176} stroke={gate ? ON : OFF} strokeWidth={2.5} style={{ transition: FADE }} />
        <text x={150} y={198} textAnchor="middle" fontSize={10} fill={INK}>{mode === "decoder" ? "EN" : "D"}</text>
        <rect x={110} y={14} width={80} height={162} rx={6} fill="none" stroke={INK} strokeWidth={1.5} />
        <text x={150} y={98} textAnchor="middle" fontSize={12} fill={INK}>{mode === "decoder" ? "3:8" : "1:8"}</text>
        <text x={150} y={113} textAnchor="middle" fontSize={10} fill={LINE}>{mode === "decoder" ? "decoder" : "DEMUX"}</text>
        {out.map((v, i) => (
          <g key={i}>
            <line x1={190} y1={24 + i * 20} x2={262} y2={24 + i * 20} stroke={v ? ON : i === code ? LINE : OFF} strokeWidth={v ? 3 : 2} style={{ transition: FADE }} />
            <text x={268} y={28 + i * 20} fontSize={11} fontWeight={v ? 700 : 400} fill={v ? ON : LINE}>Y{i}{v ? " = 1" : ""}</text>
          </g>
        ))}
      </svg>
      <Controls s={s} />
      <Caption>
        {mode === "decoder"
          ? gate ? `The select bits read ${bin(code, 3)}, which is ${code}, so only Y${code} is 1. Exactly one output is ever on: this is how a memory picks one row.`
            : "Enable is 0, so every output stays 0 whatever the select bits say. Enables let two small decoders act as one bigger one."
          : gate ? `D = 1 comes out on Y${code}, the output the select bits name. Every other output is 0.`
            : `D = 0, so Y${code} carries a 0 too. The select bits choose where D goes; D decides what arrives there.`}
      </Caption>
    </AnimCard>
  );
}

// ── Number Systems: hex and octal by grouping bits ────────────────────────────
type GroupMode = "hex" | "octal" | "back";
export function HexGroup() {
  const [mode, setMode] = useState<GroupMode>("hex");
  const [src, setSrc] = useState<Record<GroupMode, string>>({ hex: "11010110", octal: "110101", back: "D6" });
  const raw = src[mode].trim(), back = mode === "back", size = mode === "octal" ? 3 : 4;
  const ok = back ? /^[0-9A-Fa-f]{1,4}$/.test(raw) : /^[01]{1,16}$/.test(raw);
  const g = !back && ok ? groupBits(raw, size) : null, h = back && ok ? hexToGroups(raw) : null;
  const n = g ? g.groups.length : h ? h.length : 0;
  const s = useSteps(n + 1, `${mode}${raw}`, 1100);
  const base = mode === "octal" ? "₈" : "₁₆";
  const shownGroups = g ? [...g.groups].reverse() : [];   // left to right as written
  const weights = size === 4 ? [8, 4, 2, 1] : [4, 2, 1];
  const answer = g ? shownGroups.map((x, i) => (n - 1 - i < s.step ? x.digit : "·")).join("") : "";
  const bitsBack = h ? h.map((x, i) => (i < s.step ? x.bits : "····")).join(" ") : "";
  return (
    <AnimCard title="Hex and octal by grouping bits" hint="Each hex digit is exactly 4 bits, and each octal digit 3. Group from the right and read each group on its own.">
      <div className="flex flex-wrap items-center gap-1.5">
        {([["hex", "Binary to hex"], ["octal", "Binary to octal"], ["back", "Hex to binary"]] as const).map(([m, label]) => (
          <button key={m} type="button" className={chip(mode === m)} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-[14px] text-ghost">
        {back ? "Hex" : "Binary"}
        <input className="w-44 px-2 py-1 rounded border border-rim/60 bg-void font-mono text-[14px] text-bright" value={src[mode]} spellCheck={false}
               onChange={(e) => setSrc({ ...src, [mode]: e.target.value })} aria-label={back ? "Hex number" : "Binary number"} />
      </label>
      {!ok && <p className="text-[13px] text-warn">{back ? "Use 1 to 4 hex digits: 0 to 9 and A to F." : "Use 1 to 16 bits, only 0s and 1s."}</p>}
      {g && (
        <div className="flex flex-wrap gap-2 font-mono">
          {shownGroups.map((x, i) => {
            const fromRight = n - 1 - i, done = fromRight < s.step, hot = fromRight === s.step - 1;
            return (
              <div key={i} className={`rounded-lg border px-2 py-1.5 transition-colors duration-200 ${hot ? "border-info bg-info/10" : done ? "border-phosphor/50" : "border-rim/50"}`}>
                <div className="flex gap-1 text-[16px]">
                  {x.bits.split("").map((b, j) => {
                    const pad = i === 0 && j < g.added;
                    return <span key={j} className={`w-5 text-center ${pad ? "text-info" : b === "1" ? "text-bright" : "text-dim"}`}>{b}</span>;
                  })}
                </div>
                <div className="flex gap-1 text-[10px] text-dim">{weights.map((w) => <span key={w} className="w-5 text-center">{w}</span>)}</div>
                <div className={`text-center text-[18px] font-bold min-h-[1.4em] ${done ? "text-phosphor anim-in" : "text-transparent"}`}>{done ? x.digit : "·"}</div>
              </div>
            );
          })}
        </div>
      )}
      {h && (
        <div className="flex flex-wrap gap-2 font-mono">
          {h.map((x, i) => (
            <div key={i} className={`rounded-lg border px-2 py-1.5 text-center transition-colors duration-200 ${i === s.step - 1 ? "border-info bg-info/10" : i < s.step ? "border-phosphor/50" : "border-rim/50"}`}>
              <div className="text-[18px] font-bold text-bright">{x.digit}</div>
              <div className={`text-[16px] ${i < s.step ? "text-phosphor anim-in" : "text-transparent"}`}>{i < s.step ? x.bits : "0000"}</div>
            </div>
          ))}
        </div>
      )}
      {ok && <p className="font-mono text-[15px] text-bright min-h-[1.5em]">{g ? `${raw}₂ = ${answer}${base}` : `${raw.toUpperCase()}₁₆ = ${bitsBack}₂`}</p>}
      <Controls s={s} />
      <Caption>
        {!ok ? "Type a number to convert."
          : g ? (s.step === 0
              ? `Split into groups of ${size} from the right.${g.added ? ` The leftmost group is short, so pad it with ${g.added === 1 ? "a 0" : `${g.added} 0s`} on the left, which doesn't change the value.` : ""}`
              : s.step < n
                ? `${g.groups[s.step - 1].bits} is ${g.groups[s.step - 1].value}, so this group is the digit ${g.groups[s.step - 1].digit}. Each group is read on its own, with weights ${weights.join(", ")}.`
                : `${g.groups[n - 1].bits} is ${g.groups[n - 1].digit}, the last digit. So ${raw}₂ = ${answer}${base}, which is ${parseInt(raw, 2)} in decimal. No division needed, just grouping.`)
          : s.step === 0 ? "Going back is the same idea: write each hex digit as its 4 bits, in the same order."
          : s.step < n ? `${h![s.step - 1].digit} is ${h![s.step - 1].bits}.`
          : `${h![n - 1].digit} is ${h![n - 1].bits}. Put the groups side by side: ${h!.map((x) => x.bits).join(" ")}. Leading zeros can be dropped.`}
      </Caption>
    </AnimCard>
  );
}

// ── Registers: a universal shift register ─────────────────────────────────────
const MODE_NAMES = ["Hold", "Shift right", "Shift left", "Load"];
export function UniversalRegister() {
  const [d, setD] = useState(0b1011);
  const [sin, setSin] = useState(0);
  const s = useSteps(UNIVERSAL_DEMO.length + 1, `${d},${sin}`, 1600);
  const history = UNIVERSAL_DEMO.reduce<number[]>((h, m) => [...h, universalNext(h[h.length - 1], m, d, sin)], [0]);
  const q = history[s.step], prev = history[Math.max(0, s.step - 1)], mode = s.step ? UNIVERSAL_DEMO[s.step - 1] : null;
  // what each flip-flop's MUX offers, in s1 s0 order: hold, right (from the bit above), left (from the bit below), load
  const inputs = (i: number) => [`Q${i}`, i === 3 ? "SI" : `Q${i + 1}`, i === 0 ? "SI" : `Q${i - 1}`, `D${i}`];
  return (
    <AnimCard title="A universal shift register, one clock at a time" hint="Every flip-flop has a 4-to-1 MUX in front. The mode bits s1 s0 pick the same input on all four, so one register can hold, shift either way, or load.">
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-ghost">
        <span className="flex items-center gap-1">Data
          {[3, 2, 1, 0].map((i) => <button key={i} type="button" className={chip(!!((d >> i) & 1))} aria-label={`D${i} is ${(d >> i) & 1}`} onClick={() => setD(d ^ (1 << i))}>{(d >> i) & 1}</button>)}
        </span>
        <button type="button" className={chip(!!sin)} aria-label={`Serial in is ${sin}`} onClick={() => setSin(sin ^ 1)}>Serial in = {sin}</button>
      </div>
      <div className="flex flex-wrap gap-1.5 text-[12px]">
        {UNIVERSAL_DEMO.map((m, i) => <span key={i} className={`rounded border px-2 py-0.5 tabular-nums transition-colors duration-200 ${i === s.step - 1 ? "border-info bg-info/15 text-bright" : i < s.step ? "border-rim text-pale" : "border-rim/40 text-dim"}`}>{(m >> 1) & 1}{m & 1} {MODE_NAMES[m]}</span>)}
      </div>
      <div className="grid grid-cols-4 gap-2 max-w-[440px]">
        {[3, 2, 1, 0].map((i) => {
          const bit = (q >> i) & 1, changed = s.step > 0 && ((q ^ prev) >> i) & 1;
          return (
            <div key={i} className="min-w-0 space-y-1.5">
              <div className="rounded border border-rim/50 p-1 font-mono text-[11px] leading-tight">
                {inputs(i).map((name, k) => <div key={k} className={`rounded px-1 transition-colors duration-200 ${mode === k ? "bg-info/25 text-bright" : "text-dim"}`}>{(k >> 1) & 1}{k & 1} {name}</div>)}
              </div>
              <div className={`h-12 rounded-lg border flex items-center justify-center font-mono text-[20px] font-bold transition-[background-color,border-color,color] duration-200 ease-out ${bit ? "border-phosphor/60 bg-phosphor/10 text-phosphor" : "border-rim/50 text-dim"}`}>
                <span key={`${s.step}${bit}`} className={changed ? "anim-in" : ""}>{bit}</span>
              </div>
              <div className="text-center text-[11px] text-dim">Q{i}</div>
            </div>
          );
        })}
      </div>
      <Controls s={s} />
      <Caption>
        {mode === null ? "The register starts at 0000. Play runs six clock edges with different mode bits; set the data and serial input first if you like."
          : mode === 0 ? "s1 s0 = 00: every MUX feeds each flip-flop its own output, so the clock edge changes nothing."
          : mode === 3 ? `s1 s0 = 11: every MUX picks its data input, so all four bits load at once, on one edge: ${bin(q, 4)}.`
          : mode === 1 ? `s1 s0 = 01: each flip-flop takes the bit above it, so everything moves one place towards bit 0. Serial in (${sin}) enters at the top and bit 0 (${prev & 1}) falls out: ${bin(prev, 4)} becomes ${bin(q, 4)}.${sin ? "" : ` As a number, ${prev} became ${q}: halved, rounding down.`}`
          : `s1 s0 = 10: each flip-flop takes the bit below it, so everything moves towards bit 3. Serial in (${sin}) enters at bit 0 and bit 3 (${(prev >> 3) & 1}) falls out: ${bin(prev, 4)} becomes ${bin(q, 4)}.${!sin && !((prev >> 3) & 1) ? ` As a number, ${prev} became ${q}: doubled.` : ""}`}
      </Caption>
    </AnimCard>
  );
}

// ── Arithmetic Circuits: where each lookahead carry comes from ─────────────────
const SUB = "₀₁₂₃₄";
export function LookaheadCarries() {
  const [a, setA] = useState(6);
  const [b, setB] = useState(3);
  const [c0, setC0] = useState(0);
  const A = a & 15, B = b & 15, L = lookahead(A, B, c0), s = useSteps(4, `${A},${B},${c0}`, 1600);
  const terms = (i: number) => {   // the terms of c_i, shortest first: k = i-1 .. 0, then -1 for c0
    const out: { k: number; text: string }[] = [];
    for (let k = i - 1; k >= -1; k--) {
      const ps = Array.from({ length: i - 1 - k }, (_, j) => `p${SUB[i - 1 - j]}`).join("");
      out.push({ k, text: `${ps}${k >= 0 ? `g${SUB[k]}` : `c${SUB[0]}`}` });
    }
    return out;
  };
  const reason = (i: number) => {
    const k = L.why[i - 1]!;
    if (k === -1) return `c${SUB[i]} = 1 because c₀ = 1 and every column below it propagates`;
    const pass = Array.from({ length: i - 1 - k }, (_, j) => k + 1 + j);
    return `c${SUB[i]} = 1 because column ${k} generates${pass.length ? ` and column${pass.length > 1 ? "s" : ""} ${pass.join(" and ")} pass${pass.length > 1 ? "" : "es"} it on` : ""}`;
  };
  const row = (label: string, vals: number[], show: boolean, hot = false) => (
    <tr className={`transition-opacity duration-200 ${show ? "opacity-100" : "opacity-0"}`} aria-hidden={!show}>
      <td className="pr-3 text-[12px] text-dim whitespace-nowrap">{label}</td>
      {[3, 2, 1, 0].map((i) => <td key={i} className={`w-9 text-center ${hot && vals[i] ? "text-phosphor font-bold" : vals[i] ? "text-pale" : "text-dim"}`}>{vals[i]}</td>)}
    </tr>
  );
  const ones = [1, 2, 3, 4].filter((i) => L.c[i]);
  return (
    <AnimCard title="Where each lookahead carry comes from" hint="Work out g and p for every column at once, then read each carry straight off its equation. No carry waits for another.">
      <div className="flex flex-wrap items-center gap-3 text-[14px] text-ghost">
        <label className="flex items-center gap-1.5">A <input type="number" className={field} min={0} max={15} value={A} onChange={(e) => setA(Math.max(0, Math.floor(+e.target.value) || 0))} /></label>
        <label className="flex items-center gap-1.5">B <input type="number" className={field} min={0} max={15} value={B} onChange={(e) => setB(Math.max(0, Math.floor(+e.target.value) || 0))} /></label>
        <button type="button" className={chip(!!c0)} aria-label={`c0 is ${c0}`} onClick={() => setC0(c0 ^ 1)}>c₀ = {c0}</button>
      </div>
      <div className="overflow-x-auto">
        <table className="font-mono text-[15px]">
          <thead><tr><td className="pr-3 text-[11px] text-dim">column</td>{[3, 2, 1, 0].map((i) => <th key={i} className="w-9 text-[11px] font-normal text-dim">{i}</th>)}</tr></thead>
          <tbody>
            {row("a", [0, 1, 2, 3].map((i) => (A >> i) & 1), true)}
            {row("b", [0, 1, 2, 3].map((i) => (B >> i) & 1), true)}
            {row("g = ab", L.g, s.step >= 1, true)}
            {row("p = a⊕b", L.p, s.step >= 1)}
            {row("carry in", L.c.slice(0, 4), s.step >= 2, true)}
            {row("sum", [0, 1, 2, 3].map((i) => (L.sum >> i) & 1), s.step >= 3, true)}
          </tbody>
        </table>
      </div>
      <div className={`space-y-0.5 font-mono text-[13px] transition-opacity duration-200 ${s.step >= 2 ? "opacity-100" : "opacity-40"}`}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-wrap gap-x-1.5">
            <span className="text-ghost">c{SUB[i]} =</span>
            {terms(i).map((t, j) => (
              <span key={t.k} className="text-dim">{j ? "+ " : ""}<span className={s.step >= 2 && L.why[i - 1] === t.k ? "rounded bg-phosphor/20 px-1 text-phosphor font-bold" : ""}>{t.text}</span></span>
            ))}
            <span className={`ml-1 ${s.step >= 2 ? (L.c[i] ? "text-phosphor" : "text-dim") : "text-transparent"}`}>= {L.c[i]}</span>
          </div>
        ))}
      </div>
      <Controls s={s} />
      <Caption>
        {s.step === 0 ? `${A} + ${B}${c0 ? " + 1" : ""}. A column generates a carry when both its bits are 1, and propagates one when exactly one is.`
          : s.step === 1 ? `One gate delay later, every g and p is ready at once. ${L.g.some(Boolean) ? `Column${L.g.filter(Boolean).length > 1 ? "s" : ""} ${[0, 1, 2, 3].filter((i) => L.g[i]).join(" and ")} generate${L.g.filter(Boolean).length > 1 ? "" : "s"}.` : "No column generates."}`
          : s.step === 2 ? (ones.length ? `${ones.map(reason).join(". ")}. All four carries come out of two levels of logic, at the same time.` : "No term is 1 anywhere, so every carry is 0. They were all known after the same two gate delays.")
          : `Each sum bit is p ⊕ carry in, one more gate delay: ${bin(L.sum, 4)}${L.cout ? " with a carry out" : ""}, which is ${A + B + c0}. Nothing waited for a ripple.`}
      </Caption>
    </AnimCard>
  );
}
