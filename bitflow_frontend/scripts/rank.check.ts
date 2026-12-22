/**
 * scripts/rank.check.ts — rankings (lib/rank): 1,000 random reorderings end in the server's order with every row starting
 * in its own old slot, your row passes people when it reaches them, movement since midnight against a slow count,
 * goals, countdown, the saved order holds no names, and one material per league tier.
 */
import assert from "node:assert/strict";
import { GAP, MAX_LEAD_MS, ROW, SWAP_MS, bezier, leadMs, movedSentence, parseSnapshot, passTime, planMoves, rowCode, slotTop, snapshot, type Ranked } from "../lib/rank/motion";
import { goalSentence, movement, nextGoal, timeLeft } from "../lib/rank/standings";
import { MATERIALS } from "../lib/rank/materials";
import { TIERS, ordinal } from "../lib/leagues";

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

const people = Array.from({ length: 60 }, (_, i) => `u${i}`);
for (let t = 0; t < 1000; t++) {
  const prev = shuffle(people).slice(0, Math.floor(rnd() * 51)), now = shuffle(people).slice(0, 1 + Math.floor(rnd() * 50));
  const you = rnd() < 0.8 ? now[Math.floor(rnd() * now.length)] : null, lead = rnd() < 0.5;
  const moves = planMoves(prev, now, you, lead);
  assert.deepEqual(moves.map((m) => m.key), now, "one move per row, in the server's order");
  assert.deepEqual(moves.map((m) => m.to), now.map((_, i) => i), "every row ends in its own slot");
  const stayed = moves.filter((m) => !m.entering);
  assert.deepEqual([...stayed].sort((a, b) => a.from - b.from).map((m) => m.key), prev.filter((k) => now.includes(k)), "starts in the old order");
  assert.deepEqual(stayed.map((m) => m.from).sort((a, b) => a - b), stayed.map((_, i) => i), "no two rows start in one slot");
  for (const m of moves) {
    assert.ok(m.delay >= 0 && m.delay + m.duration <= MAX_LEAD_MS + SWAP_MS, "over in time");
    assert.ok(m.entering === !prev.includes(m.key));
    assert.ok(!m.lead || (m.key === you && lead));
  }
}
assert.deepEqual(planMoves(["a", "a", "b"], ["b", "a"], null, false).map((m) => m.from), [1, 0], "a repeated code doesn't break the slots");

// You climb from 5th to 2nd: the people you pass give way in the order you reach them, the rest stand still.
const climb = planMoves(["a", "b", "c", "d", "me", "e"], ["a", "me", "b", "c", "d", "e"], "me", true);
const delay = Object.fromEntries(climb.map((m) => [m.key, m.delay]));
assert.ok(delay.d < delay.c && delay.c < delay.b, "nearest first");
assert.equal(climb.find((m) => m.lead)!.duration, leadMs(3));
assert.deepEqual([delay.a, delay.e], [0, 0]);
assert.ok(leadMs(40) === MAX_LEAD_MS && leadMs(1) < 500);
const e = bezier(0.77, 0, 0.175, 1);
for (let x = 0, last = 0; x <= 1; x += 0.05) { assert.ok(e(x) >= last - 1e-9); last = e(x); }
assert.ok(Math.abs(passTime(4, 1, 2.5, 1000) / 1000 - 0.5) < 0.06, "half way in distance is about half way in time");

assert.deepEqual([0, 1, 2, 3].map((i) => slotTop(i, [2])), [0, ROW, 2 * ROW + GAP, 3 * ROW + GAP], "the zone line's gap follows row 2");

// Movement since midnight, against counting the slow way over everybody.
for (let t = 0; t < 300; t++) {
  const limit = 10;
  const all = people.map((id) => ({ id, was: Math.floor(rnd() * 40), today: rnd() < 0.15 ? 1 + Math.floor(rnd() * 60) : 0 }));
  const gained = new Map(all.filter((u) => u.today).map((u) => [u.id, u.today]));
  const ranked = all.map((u) => ({ id: u.id, score: u.was + u.today })).filter((u) => u.score > 0).sort((a, b) => b.score - a.score);
  const got = movement(ranked.slice(0, limit + gained.size), gained, limit);
  for (const r of ranked.slice(0, limit)) {
    const u = all.find((x) => x.id === r.id)!;
    const then = 1 + all.filter((x) => x.was > u.was).length, nowRank = 1 + ranked.filter((x) => x.score > r.score).length;
    assert.equal(got.get(r.id), u.was <= 0 || then > limit ? "new" : then - nowRank, `${r.id} was ${then}, is ${nowRank}`);
  }
}

const rows = [{ rank: 1, value: 90 }, { rank: 2, value: 60 }, { rank: 3, value: 50, you: true }, { rank: 4, value: 10 }];
assert.deepEqual(nextGoal(rows, 1), { pass: { xp: 11, rank: 2 }, line: 41, cushion: null });
assert.deepEqual(nextGoal(rows.map((r) => ({ ...r, you: r.rank === 1 })), 1), { pass: null, line: null, cushion: 30 });
assert.deepEqual(nextGoal([{ rank: 1, value: 5, you: true }], 0), { pass: null, line: null, cushion: null }, "alone");
assert.equal(nextGoal([{ rank: 1, value: 5 }], 0), null, "not on the board");
assert.deepEqual(nextGoal([{ rank: 1, value: 9 }, { rank: 2, value: 5 }, { rank: 2, value: 5, you: true }], 0)!.pass, { xp: 5, rank: 1 }, "a shared place isn't above you");

const say = (r: typeof rows, up: number) => goalSentence(nextGoal(r, up)!, up, "alone");
assert.equal(say(rows, 1), "11 XP to pass 2nd place, 41 XP to reach the promotion line.");
assert.equal(say(rows, 2), "11 XP takes you over the promotion line.");
assert.equal(say(rows, 3), "You're 40 XP clear of the promotion line. 11 XP to pass 2nd place.");
assert.equal(say(rows.map((r) => ({ ...r, you: r.rank === 1 })), 0), "You lead by 30 XP.");
assert.equal(say(rows, 0), "11 XP to pass 2nd place.");
assert.equal(say([{ rank: 1, value: 5, you: true }], 0), "alone");

const at = Date.parse("2026-12-21T00:00:00Z");
assert.deepEqual(timeLeft("2026-12-24T14:22:05Z", at), { d: 3, h: 14, m: 22, s: 5 });
assert.equal(timeLeft("2026-12-20T00:00:00Z", at), null);

const board = [{ key: "asha", rank: 1, value: 30 }, { key: "ravi_k", rank: 2, value: 20, you: true }];
const saved = JSON.stringify(snapshot(board, "w1"));
assert.ok(!/asha|ravi/.test(saved), "no names in the browser's copy");
assert.deepEqual(parseSnapshot(saved, "w1"), snapshot(board, "w1"));
assert.equal(parseSnapshot(saved, "w2"), null, "last week's order says nothing about this week's");
for (const bad of [null, "", "{", "[]", '{"epoch":"","order":[1]}', '{"epoch":"","order":"x"}']) assert.equal(parseSnapshot(bad, ""), null);
const moved = (now: Ranked[]) => movedSentence(parseSnapshot(saved, "w1"), snapshot(now, "w1"), ordinal);
assert.equal(moved([{ key: "ravi_k", rank: 1, value: 40, you: true }, { key: "asha", rank: 2, value: 30 }]), "You moved up 1 place since your last visit, from 2nd to 1st.");
assert.equal(moved(board), null);
assert.equal(moved([{ key: "asha", rank: 1, value: 30 }, { key: "ravi_k", rank: 1, value: 30, you: true }]), "You moved up 1 place since your last visit, from 2nd to 1st.", "a shared place counts as the place shown");
assert.equal(moved([{ key: "someone", rank: 1, value: 40, you: true }, { key: "asha", rank: 2, value: 30 }]), null, "another account on this browser");
assert.equal(new Set(people.map(rowCode)).size, people.length);

assert.equal(MATERIALS.length, TIERS.length, "one material per tier");
assert.deepEqual(MATERIALS.map((m) => m.symbol), ["Cu", "Si", "Ge", "Ga", "In", "Hf", "Ta", "W", "Pt", "C"]);
console.log("rank ok");
