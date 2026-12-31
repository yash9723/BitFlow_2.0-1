/**
 * lib/sumo/server.ts — Gate Sumo on the server (the ring: ring.ts; what a robot is: robot.ts).
 *   enter(userId, code, kind)  turn the code into gates, weigh it, and fight it against every robot in a class
 *   standings(viewerId)     the three classes, best robot first, and the viewer's own robots
 *   watch(aId, bId, viewer) the three bouts between two robots, as motor commands: never code or gates
 *
 * The server's own netlist decides the weight and every result. A robot may fight in any class it isn't too heavy for. A
 * learner has one robot in each class; a new one takes its place. Each robot meets each other one in its class, and BitFlow's own, from three starts. Results are kept, bouts are
 * worked out again when someone watches. Names and faces follow the public-boards rule: under-18s show as "Student xxxx".
 */
import { createHash } from "node:crypto";
import { checkAchievements } from "@/lib/achievements-server";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import { boardOnBackend } from "@/lib/backend";
import { designPolicyViolation } from "@/lib/grading";
import { photoUrl } from "@/lib/photo";
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";
import { PRIVACY_SELECT, isMinor, publicName } from "@/lib/privacy";
import { hiddenRefs } from "@/lib/repo-server";
import { HOUSE } from "@/lib/sumo/house";
import { POINTS, RULES, STARTS, turned, type Ending } from "@/lib/sumo/ring";
import { CLASSES, MAX_CODE_CHARS, TOP_MODULE, fight, isClass, looksOf, match, packNet, robotFrom, startProblem, unpackNet, type ClassId, type Robot } from "@/lib/sumo/robot";

const RANKED_USER = { role: { not: "ADMIN" }, bannedAt: null };
/** An entry stops fighting after this long; the pairs left over are fought with the next entry. */
const FIGHT_MS = 60_000;

/** Why code can't be entered as it stands, or null. */
export function codeProblem(code: string): string | null {
  if (!code.trim()) return "There's no robot to enter.";
  if (code.length > MAX_CODE_CHARS) return `The robot's code is over ${MAX_CODE_CHARS / 1000} KB.`;
  const bare = code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " ");
  if (!new RegExp(`\\bmodule\\s+${TOP_MODULE}\\b`).test(bare)) return `The robot needs a module called ${TOP_MODULE}.`;
  if (/\(\*(?!\s*\))/.test(bare)) return "Attributes (* like this *) aren't allowed in a robot.";
  if (/\$readmem/.test(bare)) return "$readmem isn't allowed: a robot carries no files.";
  return startProblem(code) ?? designPolicyViolation(code, []);
}

const houseRobots = new Map<string, Robot>();
function houseRobot(id: string): Robot {
  let r = houseRobots.get(id);
  if (!r) { const made = robotFrom(unpackNet(HOUSE.find((h) => h.id === id)!.net)); if (!made.ok) throw new Error(`${id}: ${made.error}`); houseRobots.set(id, r = made.robot); }
  return r;
}
const housePlays = (r: Robot, kind: string): Record<string, string> => Object.fromEntries(HOUSE.filter((h) => h.kind === kind).map((h) => [h.id, match(r, houseRobot(h.id))]));

export type Entered = { ok: false; message: string } | { ok: true; id: string; again: boolean; kind: ClassId; gates: number; ffs: number; weight: number; house: Record<string, string>; rank: number; of: number };

/** `wanted`: the class to fight in; left out, the lightest one it fits. */
export async function enter(userId: string, code: string, wanted?: ClassId): Promise<Entered> {
  const bad = codeProblem(code);
  if (bad) return { ok: false, message: bad };
  const codeHash = createHash("sha256").update(code.replace(/\s+/g, " ").trim()).digest("hex");
  const known = await prisma.sumoBot.findFirst({ where: { userId, rules: RULES, codeHash, ...(wanted ? { kind: wanted } : {}) } });
  if (known && isClass(known.kind)) return { ok: true, id: known.id, again: true, kind: known.kind, gates: known.gates, ffs: known.ffs, weight: known.weight, house: JSON.parse(known.house), ...(await place(known.kind, known.id)) };

  const made = await boardOnBackend(code).catch(() => boardOnBackend(code));      // the server closes idle connections: one more try is enough
  if (made.status !== 200 && made.status !== 422) throw new Error(`the simulator answered ${made.status}`);
  if (!made.data?.ok) return { ok: false, message: String(made.data?.error ?? made.data?.detail ?? "The robot doesn't synthesise.").slice(0, 2000) };
  const net = { ports: made.data.ports, cells: made.data.cells }, built = robotFrom(net);
  if (!built.ok) return { ok: false, message: built.error };
  const { gates, ffs, weight } = built.robot, kind = wanted ?? built.robot.kind, limit = CLASSES.find((c) => c.id === kind)!;
  if (weight > limit.limit) return { ok: false, message: `This robot weighs ${weight.toLocaleString("en")} gates, and ${limit.name} stops at ${limit.limit.toLocaleString("en")}. Make it lighter, or enter it in a heavier class.` };
  const house = housePlays(built.robot, kind);
  const data = { userId, rules: RULES, kind, code, codeHash, net: packNet(net), gates, ffs, weight, house: JSON.stringify(house) };
  // A new row, not an update: the old robot's matches go with it.
  const [, bot] = await prisma.$transaction([prisma.sumoBot.deleteMany({ where: { userId, rules: RULES, kind } }), prisma.sumoBot.create({ data, select: { id: true } })]);
  await playMissing(kind);
  await checkAchievements(userId);
  return { ok: true, id: bot.id, again: false, kind, gates, ffs, weight, house, ...(await place(kind, bot.id)) };
}

/** Fight every pair in a class that hasn't met yet. Safe to run twice at once: a pair is only ever kept once. */
export async function playMissing(kind: ClassId, ms = FIGHT_MS): Promise<number> {
  const until = Date.now() + ms, where = { rules: RULES, kind };
  const ids = (await prisma.sumoBot.findMany({ where, select: { id: true } })).map((b) => b.id).sort();
  const met = new Set((await prisma.sumoMatch.findMany({ where: { a: where }, select: { aId: true, bId: true } })).map((m) => `${m.aId} ${m.bId}`));
  const missing = ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => !met.has(`${a} ${b}`)).map((b) => [a, b] as const));
  if (!missing.length) return 0;
  const nets = await prisma.sumoBot.findMany({ where: { id: { in: [...new Set(missing.flat())] } }, select: { id: true, net: true } });
  const robots = new Map<string, Robot>();
  for (const n of nets) { const r = robotFrom(unpackNet(n.net)); if (r.ok) robots.set(n.id, r.robot); }
  const rows: { aId: string; bId: string; endings: string }[] = [];
  for (const [aId, bId] of missing) {
    if (Date.now() > until) break;
    const a = robots.get(aId), b = robots.get(bId);
    if (a && b) rows.push({ aId, bId, endings: match(a, b) });
  }
  // Someone who entered at the same moment may have kept some of these already, or replaced a robot: then only what's left.
  for (let left = rows, tries = 0; left.length && tries < 3; tries++) {
    try { await prisma.sumoMatch.createMany({ data: left }); break; } catch {
      const [there, kept] = await Promise.all([prisma.sumoBot.findMany({ where, select: { id: true } }), prisma.sumoMatch.findMany({ where: { a: where }, select: { aId: true, bId: true } })]);
      const alive = new Set(there.map((b) => b.id)), have = new Set(kept.map((m) => `${m.aId} ${m.bId}`));
      left = left.filter((r) => alive.has(r.aId) && alive.has(r.bId) && !have.has(`${r.aId} ${r.bId}`));
    }
  }
  return rows.length;
}

// ── Standings ─────────────────────────────────────────────────────────────────
const USER = { id: true, username: true, publicProfile: true, bannedAt: true, avatar: true, photoAt: true, ...PRIVACY_SELECT } as const;
const FACTS = { id: true, userId: true, kind: true, gates: true, ffs: true, weight: true, house: true, createdAt: true } as const;
/** won, tied and lost: bouts, a win being a push-out or nearer the middle on time. score: points taken, out of 100. */
export interface Tally { won: number; tied: number; lost: number; score: number }
function tally(all: string): Tally {
  let won = 0, tied = 0, lost = 0, points = 0;
  for (const e of all as Iterable<Ending>) { points += POINTS[e]; if (e === "=") tied++; else if (e === "W" || e === "w") won++; else lost++; }
  return { won, tied, lost, score: all.length ? Math.round((1000 * points) / (3 * all.length)) / 10 : 0 };
}
const flip = (endings: string) => [...endings].map((e) => turned(e as Ending)).join("");

interface Stood extends Tally { id: string; userId: string; kind: ClassId; gates: number; ffs: number; weight: number; at: number; rank: number }
/** One class, best score first; the lighter robot goes ahead on a tie, then the older one. */
async function table(kind: ClassId): Promise<Stood[]> {
  const where = { rules: RULES, kind, user: RANKED_USER };
  const [bots, matches] = await Promise.all([prisma.sumoBot.findMany({ where, select: FACTS }), prisma.sumoMatch.findMany({ where: { a: where, b: where }, select: { aId: true, bId: true, endings: true } })]);
  const all = new Map(bots.map((b) => [b.id, Object.values(JSON.parse(b.house) as Record<string, string>).join("")]));
  for (const m of matches) { all.set(m.aId, (all.get(m.aId) ?? "") + m.endings); all.set(m.bId, (all.get(m.bId) ?? "") + flip(m.endings)); }
  return bots.map((b) => ({ id: b.id, userId: b.userId, kind, gates: b.gates, ffs: b.ffs, weight: b.weight, at: b.createdAt.getTime(), rank: 0, ...tally(all.get(b.id) ?? "") }))
    .sort((a, b) => b.score - a.score || a.weight - b.weight || a.at - b.at).map((b, i) => ({ ...b, rank: i + 1 }));
}
async function place(kind: ClassId, id: string) { const t = await table(kind); return { rank: t.findIndex((b) => b.id === id) + 1, of: t.length }; }

const LIMIT = 100;
/** For a visitor (no viewer) this comes from the cache, lib/public-cache.ts. */
export const standings = (viewerId: string | null) =>
  viewerId ? standingsFor(viewerId) : publicRead("people", ["sumo"], () => standingsFor(viewerId));
async function standingsFor(viewerId: string | null) {
  const [tables, hidden, mine] = await Promise.all([
    Promise.all(CLASSES.map((c) => table(c.id))), hiddenRefs("user"),
    viewerId ? prisma.sumoBot.findMany({ where: { userId: viewerId, rules: RULES }, orderBy: { createdAt: "desc" }, select: { ...FACTS, code: true } }) : [],
  ]);
  const shown = tables.map((t) => t.filter((b) => b.rank <= LIMIT || b.userId === viewerId));
  const people = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(shown.flat().map((b) => b.userId))] } }, select: USER })).map((u) => [u.id, u]));
  const row = (b: Stood) => {
    const u = people.get(b.userId)!, you = u.id === viewerId, open = u.publicProfile && !isMinor(u) && !hidden.has(u.id);
    return { ...looksOf(b.id), id: b.id, rank: b.rank, owner: publicName(u, viewerId), profile: open, you, avatar: encodeAvatar(avatarFor(u, viewerId)), photo: u.photoAt && (you || open) ? photoUrl(u.username, u.photoAt) : null,
             gates: b.gates, ffs: b.ffs, weight: b.weight, won: b.won, tied: b.tied, lost: b.lost, score: b.score };
  };
  return {
    classes: CLASSES.map((c, i) => ({ id: c.id, robots: tables[i].length, rows: shown[i].map(row) })),
    mine: mine.filter((b) => isClass(b.kind)).map((b) => { const r = tables[CLASSES.findIndex((c) => c.id === b.kind)].find((x) => x.id === b.id); return { ...looksOf(b.id), id: b.id, kind: b.kind as ClassId, code: b.code, gates: b.gates, ffs: b.ffs, weight: b.weight, rank: r?.rank ?? 0, score: r?.score ?? 0 }; }),
  };
}
export type Standings = Awaited<ReturnType<typeof standings>>;

// ── Watching ──────────────────────────────────────────────────────────────────
export interface Corner { id: string; name: string; colour: string; owner: string; you: boolean; house: boolean; kind: ClassId; weight: number }
export interface Watched { a: Corner; b: Corner; bouts: { start: number; ending: Ending; tapes: [string, string] }[] }
async function corner(id: string, viewerId: string | null): Promise<{ corner: Corner; robot: Robot } | null> {
  const h = HOUSE.find((x) => x.id === id);
  if (h) return { corner: { id, name: h.name, colour: h.colour, owner: "BitFlow", you: false, house: true, kind: h.kind, weight: h.weight }, robot: houseRobot(id) };
  const b = await prisma.sumoBot.findFirst({ where: { id, rules: RULES, user: { OR: [RANKED_USER, { id: viewerId ?? "" }] } }, select: { id: true, kind: true, weight: true, net: true, user: { select: USER } } });
  if (!b || !isClass(b.kind)) return null;
  const r = robotFrom(unpackNet(b.net));
  return r.ok ? { corner: { ...looksOf(id), id, owner: publicName(b.user, viewerId), you: b.user.id === viewerId, house: false, kind: b.kind, weight: b.weight }, robot: r.robot } : null;
}
export async function watch(aId: string, bId: string, viewerId: string | null): Promise<Watched | null> {
  const [a, b] = await Promise.all([corner(aId, viewerId), corner(bId, viewerId)]);
  if (!a || !b) return null;
  const bouts = STARTS.map((_, start) => { const r = fight(start, a.robot, b.robot); return { start, ending: r.ending, tapes: r.tapes.map((t) => Buffer.from(t).toString("base64")) as [string, string] }; });
  return { a: a.corner, b: b.corner, bouts };
}
