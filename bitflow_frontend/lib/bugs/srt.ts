/**
 * lib/bugs/srt.ts — a divider with the Pentium's mistake in its table, for /famous-bugs/pentium-division. Radix-4 SRT with the remainder
 * kept as a sum and a carry, as Edelman's "The Mathematics of the Pentium Division Bug" (SIAM Review, 1997) sets it out.
 *
 *   cell(P, D)      what the table holds, for a remainder of P/8 and a divisor from D/16 up to (D+1)/16
 *   divide(a, b)    every step of a / b with that table: what it says, and what it should say (worked out exactly, not with a mended table)
 *
 * The table is written as lines cleared of fractions, n being D + 1. In the columns whose digits can be told from the chip's own mistakes
 * they are the chip's; in the others any table that keeps to the rule gives the same quotient. scripts/famous-bugs.check.ts holds it to
 * wrong answers that real Pentiums gave.
 */
export type Digit = -2 | -1 | 0 | 1 | 2;
export const TOP = 63, BOTTOM = -64, COLUMNS = Array.from({ length: 16 }, (_, i) => 16 + i);

export function cell(P: number, D: number): Digit {
  const n = D + 1;
  if (P >= 0) return 6 * P < n ? 0 : 3 * P < 2 * n ? 1 : 3 * (P + 1) < 4 * n ? 2 : 0;
  return 6 * P + 12 + n > 0 ? 0 : 3 * P + 6 + 2 * n > 0 ? -1 : 3 * P + 6 + 4 * n > 0 ? -2 : 0;
}
/** How far a remainder can get in this column, in eighths: 8/3 of the divisor. */
export const reach = (D: number) => (4 * (D + 1)) / 3;

export interface Step { /** The row asked for, in eighths. */ P: number; q: Digit }
export interface Division { a: bigint; b: bigint; D: number; steps: Step[]; /** The step whose lookup came back 0 when it had to be 2, or -1. */ hole: number; says: string; right: string }

const F = 67n, W = F + 4n, MASK = (1n << W) - 1n, STEPS = 40;      // 4 bits before the point, 67 after it
const bits = (n: bigint) => BigInt(n.toString(2).length);

/** num/den as the Pentium's longest numbers hold it, 64 bits, printed to the 18 digits that always hold. */
export function print(num: bigint, den: bigint): string {
  let k = 64n - bits(num) + bits(den), q = 0n;                      // scale so the quotient has exactly 64 bits
  const at = (s: bigint) => (s >= 0n ? [num << s, den] : [num, den << -s]);
  for (;;) { const [x, y] = at(k); if (bits(x / y) > 64n) { k--; continue; } if (bits(x / y) < 64n) { k++; continue; } q = (2n * x + y) / (2n * y); break; }
  let x = q, y = 1n, e = 0; if (k >= 0n) y <<= k; else x <<= -k;
  while (x < y) { x *= 10n; e--; } while (x >= 10n * y) { y *= 10n; e++; }
  let d = ((x * 10n ** 17n * 2n + y) / (2n * y)).toString(); if (d.length > 18) { d = d.slice(0, 18); e++; }
  if (e >= 0 && e < 15) return `${d.slice(0, e + 1)}.${d.slice(e + 1)}`;
  if (e < 0 && e >= -3) return `0.${"0".repeat(-e - 1)}${d}`;
  return `${d[0]}.${d.slice(1)}e${e}`;
}

export function divide(a: bigint, b: bigint): Division {
  const norm = (n: bigint) => { const e = bits(n) - 1n; return [(n << F) >> e, e] as const; };
  const [p, ea] = norm(a), [d, eb] = norm(b), D = Number(d >> (F - 4n)), top = (x: bigint) => Number(x >> (F - 3n));
  let s = p, c = 0n, sum = 0n, hole = -1; const steps: Step[] = [];
  for (let k = 0; k < STEPS; k++) {
    let P = (top(s) + top(c)) & 127; if (P > TOP) P -= 128;
    const q = cell(P, D); steps.push({ P, q });
    if (hole < 0 && q === 0 && 3 * P >= 2 * (D + 1)) hole = k;
    const m = q === 0 ? 0n : q === 1 || q === -1 ? d : d << 1n, t = q > 0 ? ~m & MASK : m;
    sum = sum * 4n + BigInt(q);
    [s, c] = [((s ^ c ^ t) << 2n) & MASK, ((((((s & c) | (s & t) | (c & t)) << 1n) | (q > 0 ? 1n : 0n)) & MASK) << 2n) & MASK];
  }
  const e = ea - eb - BigInt(2 * (STEPS - 1));                       // the quotient is sum x 2^e
  return { a, b, D, steps, hole, says: e >= 0n ? print(sum << e, 1n) : print(sum, 1n << -e), right: print(a, b) };
}

export const MOST_DIGITS = 18;
/** A whole number somebody typed: spaces and commas are fine. */
export function whole(text: string): bigint | string {
  const t = text.replace(/[\s,_]/g, "");
  if (!t) return "Type a whole number.";
  if (!/^\d+$/.test(t)) return "Whole numbers only, please.";
  if (t.replace(/^0+/, "").length > MOST_DIGITS) return `Up to ${MOST_DIGITS} digits.`;
  return BigInt(t) || "It can't be zero.";
}
/** The same division to a chip: moving the binary point changes nothing. */
const odd = (n: bigint) => { while (!(n & 1n)) n >>= 1n; return n; };
export const same = (a: bigint, b: bigint, c: bigint, d: bigint) => odd(a) === odd(c) && odd(b) === odd(d);

export const KNOWN = [
  { a: 4195835n, b: 3145727n, name: "The famous one" },
  { a: 1n, b: 824633702441n, name: "How it was found" },
  { a: 5505001n, b: 294911n, name: "A big miss" },
];
