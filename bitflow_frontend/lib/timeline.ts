/**
 * lib/timeline.ts — the editor timeline of a verified assessment (lib/skills.ts): how the code came to be, so a
 * reviewer can replay it and see pastes and time away from the page.
 *
 * Recorded in the browser (hooks/useAssessmentTimeline.ts) only while an assessment that sets this problem is
 * running, and only after the learner was told it would be. Sent in batches to
 * POST /api/interview/mock/[id]/timeline, which cleans each batch here and stamps when it arrived.
 * It's what the learner's browser reported, so it yields signals for a reviewer, never a verdict.
 * Pure; self-check: scripts/timeline.check.ts.
 */

export type TimelineFile = "d" | "t";   // design, testbench
export type TimelineEvent =
  | { t: number; k: "o"; f: TimelineFile; x: string }                       // the file's text when recording began
  | { t: number; k: "e"; f: TimelineFile; o: number; l: number; x: string } // at offset o, l characters became x
  | { t: number; k: "p"; f: TimelineFile; n: number }                       // a paste of n characters (its edit is recorded too)
  | { t: number; k: "b" }                                                   // left the page (tab hidden or window blurred)
  | { t: number; k: "v" };                                                  // back on the page

export interface TimelineBatch { at: number; events: TimelineEvent[] }
export type Timeline = Record<string, TimelineBatch[]>;

export const MAX_EVENTS_PER_PROBLEM = 20_000;
export const MAX_TEXT = 64 * 1024;          // one event's text
export const MAX_TIMELINE_BYTES = 2_000_000; // a whole assessment's timeline as stored
const COALESCE_MS = 2_000;

/** Adds an event to a client-side buffer, folding typing (inserts right after the previous one) into one edit. */
export function pushEvent(buf: TimelineEvent[], ev: TimelineEvent): void {
  const last = buf[buf.length - 1];
  if (ev.k === "e" && last?.k === "e" && last.f === ev.f && ev.l === 0 && last.l === 0
      && ev.t - last.t <= COALESCE_MS && ev.o === last.o + last.x.length && last.x.length + ev.x.length <= MAX_TEXT) {
    buf[buf.length - 1] = { ...last, t: ev.t, x: last.x + ev.x };
    return;
  }
  buf.push(ev);
}

const isFile = (f: unknown): f is TimelineFile => f === "d" || f === "t";
const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** The well-formed events of a posted batch, or null if it isn't a list. Bad events are dropped, not fixed. */
export function cleanEvents(raw: unknown): TimelineEvent[] | null {
  if (!Array.isArray(raw)) return null;
  const out: TimelineEvent[] = [];
  for (const e of raw.slice(0, MAX_EVENTS_PER_PROBLEM)) {
    if (!e || typeof e !== "object" || !isNum(e.t)) continue;
    const t = Math.round(e.t);
    if (e.k === "o" && isFile(e.f) && typeof e.x === "string" && e.x.length <= MAX_TEXT) out.push({ t, k: "o", f: e.f, x: e.x });
    else if (e.k === "e" && isFile(e.f) && isNum(e.o) && isNum(e.l) && typeof e.x === "string" && e.x.length <= MAX_TEXT)
      out.push({ t, k: "e", f: e.f, o: Math.round(e.o), l: Math.round(e.l), x: e.x });
    else if (e.k === "p" && isFile(e.f) && isNum(e.n)) out.push({ t, k: "p", f: e.f, n: Math.round(e.n) });
    else if (e.k === "b" || e.k === "v") out.push({ t, k: e.k });
  }
  return out;
}

/** Appends a batch for one problem, within the caps; returns false (and changes nothing) when it won't fit. */
export function appendBatch(tl: Timeline, slug: string, batch: TimelineBatch): boolean {
  const had = tl[slug] ?? [];
  if (had.reduce((n, b) => n + b.events.length, 0) + batch.events.length > MAX_EVENTS_PER_PROBLEM) return false;
  const next = { ...tl, [slug]: [...had, batch] };
  if (JSON.stringify(next).length > MAX_TIMELINE_BYTES) return false;
  tl[slug] = next[slug];
  return true;
}

export const parseTimeline = (json: string | null | undefined): Timeline => {
  try { const v = JSON.parse(json ?? "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
};

/** One problem's events in time order (batches can arrive out of order). */
export const eventsOf = (tl: Timeline, slug: string): TimelineEvent[] =>
  (tl[slug] ?? []).flatMap((b) => b.events).sort((a, b) => a.t - b.t);

export interface TimelineSummary {
  events: number; edits: number; typedChars: number;
  pastes: number; pastedChars: number; largestPaste: number;
  away: number; awayMs: number; longestAwayMs: number;
  signals: string[];
}

const minutes = (ms: number) => `${Math.round(ms / 60_000)} min`;

/**
 * Numbers a reviewer can weigh, and plain sentences for the notable ones. `until` closes time away that never
 * came back (the window ended, or the tab was closed). A problem with Submits but no events gets its own signal.
 */
export function summarize(events: TimelineEvent[], until: number, submitted = false): TimelineSummary {
  const s: TimelineSummary = { events: events.length, edits: 0, typedChars: 0, pastes: 0, pastedChars: 0, largestPaste: 0,
                               away: 0, awayMs: 0, longestAwayMs: 0, signals: [] };
  let leftAt: number | null = null;
  for (const e of events) {
    if (e.k === "e") { s.edits++; s.typedChars += e.x.length; }
    else if (e.k === "p") { s.pastes++; s.pastedChars += e.n; s.largestPaste = Math.max(s.largestPaste, e.n); }
    else if (e.k === "b" && leftAt === null) { leftAt = e.t; s.away++; }
    else if (e.k === "v" && leftAt !== null) { const d = e.t - leftAt; s.awayMs += d; s.longestAwayMs = Math.max(s.longestAwayMs, d); leftAt = null; }
  }
  if (leftAt !== null && until > leftAt) { const d = until - leftAt; s.awayMs += d; s.longestAwayMs = Math.max(s.longestAwayMs, d); }

  if (events.length === 0) { if (submitted) s.signals.push("Submitted, but no editor timeline was received."); return s; }
  if (s.largestPaste >= 200) s.signals.push(`Pasted ${s.largestPaste} characters at once.`);
  // typedChars counts pasted text too (a paste is also an edit), so this is the pasted share of all inserted text.
  if (s.pastedChars >= 100 && s.pastedChars >= s.typedChars / 2) s.signals.push(`About ${Math.round((100 * s.pastedChars) / Math.max(1, s.typedChars))}% of the inserted text was pasted.`);
  if (s.awayMs >= 120_000) s.signals.push(`Away from the page ${s.away} time${s.away === 1 ? "" : "s"}, ${minutes(s.awayMs)} in all.`);
  return s;
}

/** The text of one file after each of its edits, from the first snapshot: what the replay steps through. */
export function replayFrames(events: TimelineEvent[], f: TimelineFile): { t: number; text: string }[] {
  const frames: { t: number; text: string }[] = [];
  let text: string | null = null;
  for (const e of events) {
    if (e.k === "o" && e.f === f) { text = e.x; frames.push({ t: e.t, text }); }
    else if (e.k === "e" && e.f === f && text !== null) {
      const o = Math.min(e.o, text.length);
      text = text.slice(0, o) + e.x + text.slice(Math.min(text.length, o + e.l));
      frames.push({ t: e.t, text });
    }
  }
  return frames;
}
