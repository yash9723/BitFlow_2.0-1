/**
 * lib/catch/list.ts — the AI's mistakes, and who's right. SERVER ONLY: catches.json holds a design that does what was asked, and the answer to
 * each, so no client component may import this (scripts/check-bundle-leaks.ts looks for it). A new one comes out every Monday; the list is
 * only ever added to, by scripts/make-catch.ts. When it runs out, the newest one stays.
 */
import { compile, type Sim } from "@/lib/core/compile";
import { play, type Catch, type Claim, type Rows } from "@/lib/catch/game";
import { unpackNet } from "@/lib/sumo/robot";
import list from "./catches.json";

export interface Kept extends Omit<Catch, "n" | "par"> { id: string; /** A design that does what was asked, as Verilog and as gates. */ rightCode: string; right: string; /** The shortest way to show the mistake, and where. */ show: { rows: Rows; claim: Claim }; /** What went wrong, for people who've found it. */ why: string; /** The AI's own lines that are to blame, from 1. */ lines: [number, number] }
export const CATCHES = list as unknown as Kept[];
/** The Monday of number 1. The first few were out together. */
export const FIRST = "2026-12-07";
const WEEK = 7 * 86_400_000;
export const latest = (now = Date.now()) => Math.max(1, Math.min(CATCHES.length, Math.floor((now - Date.parse(FIRST)) / WEEK) + 1));
export const isOut = (n: unknown, now = Date.now()): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= latest(now);
/** The day the next one comes, or null when there's none waiting. */
export const next = (now = Date.now()) => (latest(now) < CATCHES.length ? new Date(Date.parse(FIRST) + latest(now) * WEEK).toISOString().slice(0, 10) : null);

export function view(n: number): Catch {
  const { id: _id, right: _right, rightCode: _code, show, why: _why, lines: _lines, ...open } = CATCHES[n - 1];
  return { ...open, n, par: show.rows.length };
}
const sims = new Map<string, Sim>(), sim = (net: string) => { let s = sims.get(net); if (!s) sims.set(net, (s = compile(unpackNet(net)))); return s; };

/** The answer to one that isn't the newest any more. */
export const answer = (n: number, now = Date.now()) => { if (!isOut(n, now) || n >= latest(now)) return null; const c = CATCHES[n - 1], v = judge(n, c.show.rows, c.show.claim); return v.right ? { ...v, ...c.show } : null; };
export interface Found { value: number; should: number; why: string; lines: [number, number]; par: number }
/** Is that output wrong in that cycle? The mistake is only explained to somebody who's right. */
export function judge(n: number, rows: Rows, claim: Claim): { right: false; /** Something is wrong somewhere in this run. */ near: boolean } | ({ right: true } & Found) {
  const c = CATCHES[n - 1], ai = play(sim(c.net), c, rows), want = play(sim(c.right), c, rows), value = ai[claim.cycle][claim.output], should = want[claim.cycle][claim.output];
  return value === should ? { right: false, near: ai.some((r, i) => r.some((v, k) => v !== want[i][k])) } : { right: true, value, should, why: c.why, lines: c.lines, par: c.show.rows.length };
}
