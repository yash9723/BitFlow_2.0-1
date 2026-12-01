/**
 * lib/studio/transistor-challenges.ts — graded sizing tasks for the transistor lab (/studio/transistors): pick the NMOS
 * and PMOS widths of a gate so its simulated behaviour (lib/analog) meets each target. The same grader runs in the
 * browser for instant feedback and on the server (POST /api/studio/transistors/[id]) before any XP; XP is recorded
 * like a circuit challenge's (lib/lesson-progress.ts recordChallenge, ids prefixed "mos-").
 * Self-check: scripts/transistor-challenges.check.ts (each one solvable, none passed by its starting sizes).
 */
import { SKY130_TEACH, type Tech } from "@/lib/analog/mos";
import { inputCap, type GateKind, type Sizes } from "@/lib/analog/gates";
import { measure, type Measures } from "@/lib/analog/solve";
import { LEVEL_XP } from "./circuit-challenges";

export const TECH: Tech = SKY130_TEACH;
export const L = 0.15;                    // every channel is the minimum length
export const W_MIN = TECH.wmin, W_MAX = 5;
export const EDGE_PS = 5;                 // input rise and fall time used for grading

export interface Widths { wn: number; wp: number }
/** One target: what is measured, the limit, and whether it is met. */
export interface Target { label: string; value: string; goal: string; pass: boolean }

export interface TransistorChallenge {
  id: string; title: string; level: keyof typeof LEVEL_XP; xp: number;
  statement: string; hint: string;
  gate: GateKind;
  /** fF on the output, or "fo4": four copies of this same gate's input */
  load: number | "fo4";
  start: Widths;
  targets: (m: Measures, z: Sizes) => Target[];
}

const ps = (x: number) => (Number.isFinite(x) ? `${x.toFixed(1)} ps` : "never switches");
const v = (x: number) => `${x.toFixed(3)} V`;
const um2 = (x: number) => `${x.toFixed(3)} µm²`;
const pct = (a: number, b: number) => (Math.abs(a - b) / Math.max(Math.min(a, b), 1e-9)) * 100;

export const TRANSISTOR_CHALLENGES: TransistorChallenge[] = [
  {
    id: "mos-balanced-inverter", title: "Balance an inverter", level: "Beginner", xp: LEVEL_XP.Beginner, gate: "inv", load: 10,
    start: { wn: 0.42, wp: 0.42 },
    statement: "With equal widths the PMOS is weaker, so the inverter switches early. Size it so it switches at half the supply: a switching threshold within 2% of 0.9 V.",
    hint: "Holes are about 2.5 times less mobile than electrons here. To make the two transistors equally strong, how much wider must the PMOS be?",
    targets: (m) => [{ label: "Switching threshold", value: v(m.vm), goal: "0.882 to 0.918 V", pass: Math.abs(m.vm - 0.9) <= 0.018 }],
  },
  {
    id: "mos-nand-equal-edges", title: "Even out a NAND", level: "Core", xp: LEVEL_XP.Core, gate: "nand2", load: 20,
    start: { wn: 0.42, wp: 1.05 },
    statement: "This NAND's PMOS are sized like a balanced inverter's, but its output falls through two NMOS in series. Driving 20 fF, make the falling and rising delays within 5% of each other with an average of 40 ps or less, in at most 0.62 µm² of transistors.",
    hint: "Two transistors in series are like one twice as long. Make each NMOS wide enough that the stack pulls down as hard as one PMOS pulls up (shrinking the PMOS instead evens the edges but makes both slow).",
    targets: (m) => [
      { label: "Fall vs rise delay", value: `${ps(m.tpHL)} vs ${ps(m.tpLH)}`, goal: "within 5%", pass: pct(m.tpHL, m.tpLH) <= 5 },
      { label: "Average delay", value: ps(m.tpd), goal: "≤ 40 ps", pass: m.tpd <= 40 },
      { label: "Transistor area", value: um2(m.areaUm2), goal: "≤ 0.620 µm²", pass: m.areaUm2 <= 0.62 },
    ],
  },
  {
    id: "mos-nor-drive", title: "A NOR that drives like an inverter", level: "Core", xp: LEVEL_XP.Core, gate: "nor2", load: 20,
    start: { wn: 0.42, wp: 1.05 },
    statement: "A NOR pulls up through two PMOS in series, the slow kind of transistor twice over. Driving 20 fF, get its rising delay to 40 ps or less and its falling delay to 45 ps or less, in at most 0.85 µm².",
    hint: "The series PMOS need to be about twice as wide as an inverter's. But every extra µm of PMOS adds drain capacitance to the output, which slows the falling edge too.",
    targets: (m) => [
      { label: "Rising delay", value: ps(m.tpLH), goal: "≤ 40 ps", pass: m.tpLH <= 40 },
      { label: "Falling delay", value: ps(m.tpHL), goal: "≤ 45 ps", pass: m.tpHL <= 45 },
      { label: "Transistor area", value: um2(m.areaUm2), goal: "≤ 0.850 µm²", pass: m.areaUm2 <= 0.85 },
    ],
  },
  {
    id: "mos-fast-and-small", title: "Fast and small", level: "Core", xp: LEVEL_XP.Core, gate: "inv", load: 50,
    start: { wn: 0.42, wp: 1.05 },
    statement: "Drive a 50 fF wire with an average delay of 40 ps or less, using at most 0.465 µm² of transistors. A balanced inverter that fast needs about 0.48.",
    hint: "The average delay doesn't need equal edges. PMOS width buys less speed per µm than NMOS width: try a PMOS less than 2.5 times the NMOS and spend the area on the NMOS.",
    targets: (m) => [
      { label: "Average delay", value: ps(m.tpd), goal: "≤ 40 ps", pass: m.tpd <= 40 },
      { label: "Transistor area", value: um2(m.areaUm2), goal: "≤ 0.465 µm²", pass: m.areaUm2 <= 0.465 },
    ],
  },
  {
    id: "mos-fo4-ratio", title: "The best P/N ratio", level: "GATE", xp: LEVEL_XP.GATE, gate: "inv", load: "fo4",
    start: { wn: 0.42, wp: 1.05 },
    statement: "An inverter driving four copies of itself (a fan-out of 4). Its delay hardly depends on how big it is, only on the PMOS-to-NMOS ratio. Find a ratio that gets the average delay to 14.85 ps or less. The balanced 2.5 doesn't.",
    hint: "Widening the PMOS speeds up the rising edge but adds to the load every copy presents. The classic answer is the square root of the mobility ratio.",
    targets: (m, z) => [
      { label: "Average delay (FO4)", value: ps(m.tpd), goal: "≤ 14.85 ps", pass: m.tpd <= 14.85 },
      { label: "P/N ratio", value: (z.wp / z.wn).toFixed(2), goal: "your choice", pass: true },
    ],
  },
];

export const transistorChallengeById = (id: string) => TRANSISTOR_CHALLENGES.find((c) => c.id === id);

/** Widths as the grader takes them: numbers, on a 0.01 µm grid, within bounds; null if not numbers. */
export function snapWidths(x: unknown): Widths | null {
  if (!x || typeof x !== "object") return null;
  const { wn, wp } = x as Record<string, unknown>;
  if (typeof wn !== "number" || typeof wp !== "number" || !Number.isFinite(wn) || !Number.isFinite(wp)) return null;
  const snap = (w: number) => Math.min(W_MAX, Math.max(W_MIN, Math.round(w * 100) / 100));
  return { wn: snap(wn), wp: snap(wp) };
}

export const sizesOf = (w: Widths): Sizes => ({ ...w, l: L });
export const loadFf = (ch: Pick<TransistorChallenge, "load">, z: Sizes) => (ch.load === "fo4" ? 4 * inputCap(z, TECH) : ch.load);

export interface TransistorGrade { ok: boolean; targets: Target[]; widths: Widths }
/** Grade from measurements already taken (the lab simulates once per change and grades from that). */
export function gradeMeasured(ch: TransistorChallenge, w: Widths, m: Measures): TransistorGrade {
  const targets = ch.targets(m, sizesOf(w));
  return { ok: targets.every((t) => t.pass), targets, widths: w };
}
export function gradeTransistor(ch: TransistorChallenge, w: Widths): TransistorGrade {
  const z = sizesOf(w);
  return gradeMeasured(ch, w, measure(ch.gate, z, TECH, loadFf(ch, z), EDGE_PS));
}
