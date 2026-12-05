/**
 * lib/lock.ts — locked mode for mock interviews and verified assessments (lib/interview.ts, lib/skills.ts).
 *
 * The test runs fullscreen in one browser tab (components/LockedMode.tsx). That tab holds a lease on the attempt
 * (MockInterview.lockTab, renewed by a heartbeat), and the server takes Submits for the attempt's problems only
 * from the tab holding a live lease (app/api/problems/[slug]/submit). Leaving the page, leaving fullscreen or
 * opening the test in a second tab or device is a strike; the third ends the attempt, and an assessment ended that
 * way fails. A website can't stop another app or a phone: this makes switching away costly and visible, and keeps
 * a second device from submitting. Pure; self-check: scripts/lock.check.ts.
 */

export const STRIKES_TO_END = 3;
export const BEAT_MS = 10_000;
export const LEASE_MS = 30_000;          // three missed beats and the lease lapses (Submits stop until it's renewed)
export const STRIKE_DEBOUNCE_MS = 3_000; // one Alt-Tab fires blur, visibilitychange and fullscreenchange: one strike
export const FULLSCREEN_GRACE_MS = 5_000; // a stray Esc: back within this long and it isn't a strike
export const MAX_SUBMITS_PER_PROBLEM = 15; // probing the hidden tests one Submit at a time stops here
export const LOCK_COOKIE = "bf_lock";

export type StrikeKind = "left" | "fullscreen" | "second-tab";
export const STRIKE_KINDS: StrikeKind[] = ["left", "fullscreen", "second-tab"];
export const isStrikeKind = (k: unknown): k is StrikeKind => typeof k === "string" && (STRIKE_KINDS as string[]).includes(k);

export const STRIKE_TEXT: Record<StrikeKind, string> = {
  left: "left the test (another tab, window or app)",
  fullscreen: "left fullscreen",
  "second-tab": "opened the test in a second tab or device",
};

export interface Strike { at: string; kind: StrikeKind }

export function parseStrikes(json: string | null | undefined): Strike[] {
  try {
    const v = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((s) => s && typeof s.at === "string" && isStrikeKind(s.kind)) : [];
  } catch { return []; }
}

interface LeaseRow { lockTab: string | null; lockBeatAt: Date | null }

/** True when `tab` holds the attempt's lease and checked in recently. */
export const leaseLive = (row: LeaseRow, tab: string | null | undefined, now: Date) =>
  !!tab && row.lockTab === tab && !!row.lockBeatAt && now.getTime() - row.lockBeatAt.getTime() <= LEASE_MS;

/** True when some tab holds a lease that hasn't lapsed (whoever it is). */
export const leaseHeld = (row: LeaseRow, now: Date) =>
  !!row.lockTab && !!row.lockBeatAt && now.getTime() - row.lockBeatAt.getTime() <= LEASE_MS;

/**
 * What a reported strike does: nothing if one was counted in the last few seconds (the same break seen by several
 * events), otherwise the new log, the new count, and whether that ends the attempt.
 */
export function addStrike(log: Strike[], kind: StrikeKind, now: Date): { counted: false } | { counted: true; log: Strike[]; strikes: number; ended: boolean } {
  const last = log[log.length - 1];
  if (last && now.getTime() - new Date(last.at).getTime() < STRIKE_DEBOUNCE_MS) return { counted: false };
  const next = [...log, { at: now.toISOString(), kind }];
  return { counted: true, log: next, strikes: next.length, ended: next.length >= STRIKES_TO_END };
}

/** A claim from a new tab while another tab's lease is live is a strike: the test is open in two places. */
export const claimIsSecondTab = (row: LeaseRow, tab: string, now: Date) => leaseHeld(row, now) && row.lockTab !== tab;

/** A random id for this tab's hold on the lease; new on every page load, so a duplicated tab never shares one. */
export const newTabId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

export const isTabId = (t: unknown): t is string => typeof t === "string" && /^[0-9a-f]{24}$/.test(t);
