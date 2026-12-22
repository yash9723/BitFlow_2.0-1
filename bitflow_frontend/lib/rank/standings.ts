/**
 * lib/rank/standings.ts — what a ranking can truthfully say besides the order. Pure (server and browser).
 *
 *   movement(now, gained, limit)  places won or lost since midnight UTC, from the XP earned today
 *   nextGoal(rows, up)            how much XP passes the next learner, reaches the promotion line, or keeps you safe
 *   goalSentence(goal, up)        the same, in one line
 *   timeLeft(iso, now)            days, hours, minutes and seconds to go
 * Self-check: scripts/rank.check.ts.
 */
export type Movement = number | "new";

/**
 * Places moved since the day began, by id: +2 is up two, "new" wasn't ranked in the top `limit` then. `now` must hold
 * the top `limit` plus as many more as earned XP today, so that whoever was pushed out of the top is still counted.
 */
export function movement(now: readonly { id: string; score: number }[], gained: ReadonlyMap<string, number>, limit: number): Map<string, Movement> {
  const before = now.map((e) => ({ id: e.id, score: e.score - (gained.get(e.id) ?? 0) }));
  const rankIn = (list: readonly { score: number }[], score: number) => 1 + list.filter((x) => x.score > score).length;
  return new Map(now.map((e, i) => {
    const was = before[i].score, then = rankIn(before, was);
    return [e.id, was <= 0 || then > limit ? "new" : then - rankIn(now, e.score)] as const;
  }));
}

export interface GoalRow { rank: number; value: number; you?: boolean }
export interface Goal {
  /** XP that puts you ahead of the learner above, and the place that gives you. Null when nobody is above. */
  pass: { xp: number; rank: number } | null;
  /** XP that takes you over the promotion line. Null when you're over it, or there is no line. */
  line: number | null;
  /** How far ahead you are of the first learner who'd take your place (or the line). Null when nobody could. */
  cushion: number | null;
}

/** `up`: how many places move up (0 for a board without promotion). Null when you aren't on the board. */
export function nextGoal(rows: readonly GoalRow[], up = 0): Goal | null {
  const me = rows.findIndex((r) => r.you);
  if (me < 0) return null;
  const mine = rows[me].value;
  let above = me - 1;
  while (above >= 0 && rows[above].value === mine && rows[above].rank === rows[me].rank) above--;   // a shared place isn't above you
  const safe = up > 0 && me < up ? rows[up] : rows[me + 1];
  return {
    pass: above >= 0 ? { xp: rows[above].value - mine + 1, rank: rows[above].rank } : null,
    line: up > 0 && me >= up ? rows[up - 1].value - mine + 1 : null,
    cushion: safe && (me === 0 || (up > 0 && me < up)) ? mine - safe.value : null,
  };
}

const place = (n: number) => { const t = n % 100, s = t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"; return `${n}${s}`; };
const xp = (n: number) => `${n.toLocaleString("en-US")} XP`;

/** The next thing to aim for. `lone` is what to say when you have the board to yourself. */
export function goalSentence(g: Goal, up: number, lone: string): string {
  if (g.line !== null) {
    // Passing the learner above and crossing the line can be the same step: then only the line is worth saying.
    if (!g.pass || g.pass.rank <= up) return `${xp(g.line)} takes you over the promotion line.`;
    return `${xp(g.pass.xp)} to pass ${place(g.pass.rank)} place, ${xp(g.line)} to reach the promotion line.`;
  }
  const clear = g.cushion === null ? null : g.cushion === 0 ? "Level with the learner behind you." : up > 0 ? `You're ${xp(g.cushion)} clear of the promotion line.` : `You lead by ${xp(g.cushion)}.`;
  const next = g.pass && `${xp(g.pass.xp)} to pass ${place(g.pass.rank)} place.`;
  return [clear, next].filter(Boolean).join(" ") || lone;
}

/** Time to `iso` as its two or three largest parts; null once it has passed. */
export function timeLeft(iso: string, now: number): { d: number; h: number; m: number; s: number } | null {
  const ms = Date.parse(iso) - now;
  if (!(ms > 0)) return null;
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
