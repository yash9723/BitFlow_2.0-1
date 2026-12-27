/**
 * lib/fab/wafer.ts — a wafer of chips, each as big as you like and made of many copies of one live chip, and the dust that falls on it. Dust lands
 * anywhere with the same chance (`clumps` makes it uneven, as it is in a real factory), and small specks are far more common than large ones:
 * the number falls with the cube of the size, the usual rule. What a speck does to the copy it lands on is lib/fab/dust.ts. Pure.
 */
import { dice } from "@/lib/live/grid";
import { harmOf, type Floor, type Harm, type Speck } from "./dust";

/** SkyWater's wafers, and the rim that's no use, in mm. */
export const WAFER = 200, RIM = 3;
/** The smallest speck that can do harm, and the largest here: radius in µm. */
export const SMALL = 0.05, LARGE = 2;
export interface Die { /** Its middle, in mm from the wafer's. */ x: number; y: number; specks: number; harms: { speck: Speck; harm: NonNullable<Harm> }[] }

/** Where chips of this size fit, whole, on the wafer. */
export function places(side: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [], r = WAFER / 2 - RIM, n = Math.ceil(r / side) + 1;
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = (i + 0.5) * side, y = (j + 0.5) * side; if (Math.hypot(Math.abs(x) + side / 2, Math.abs(y) + side / 2) <= r) out.push({ x, y }); }
  return out;
}
export const size = (roll: () => number) => { const k = (SMALL / LARGE) ** 2; return SMALL / Math.sqrt(1 - roll() * (1 - k)); };
/** Any number of things that happen independently, this many on average. */
export function count(mean: number, roll: () => number): number { let n = 0; for (let left = mean; left > 0; left -= 30) { const end = Math.exp(-Math.min(30, left)); for (let p = roll(); p > end; p *= roll()) n++; } return n; }
export const speckOn = (f: Floor, roll: () => number): Speck => ({ layer: Math.floor(roll() * 4), kind: roll() < 0.5 ? "extra" : "missing", r: size(roll), x: roll() * f.w, y: roll() * f.h });

/** `dust`: specks per cm² over all four metals. `area`: of one chip, in mm². `clumps`: 0 for even dust; 1 or 2 is common in practice. */
export function bake(f: Floor, { dust, area, seed, clumps = 0 }: { dust: number; area: number; seed: number; clumps?: number }): Die[] {
  const roll = dice(seed), side = Math.sqrt(area), mean = (dust * area) / 100;
  // uneven dust: each chip's own rate, from a gamma distribution with this shape, gives the "negative binomial" yield
  const gamma = (a: number): number => { if (a < 1) return gamma(a + 1) * roll() ** (1 / a); const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { const n = Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll()), v = (1 + c * n) ** 3; if (v > 0 && Math.log(1 - roll()) < 0.5 * n * n + d - d * v + d * Math.log(v)) return d * v; } };
  return places(side).map(({ x, y }) => { const specks = count(clumps ? mean * gamma(1 / clumps) * clumps : mean, roll), harms: Die["harms"] = []; for (let i = 0; i < specks; i++) { const speck = speckOn(f, roll), harm = harmOf(f, speck); if (harm) harms.push({ speck, harm }); } return { x, y, specks, harms }; });
}
