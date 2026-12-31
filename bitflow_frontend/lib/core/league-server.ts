/**
 * lib/core/league-server.ts — the Core League on the server (rules: lib/core/race.ts; calendar and scores: season.ts).
 *   enter(userId, code)      check a CPU, race it, measure its clock and area, and keep it if it's right
 *   league(viewerId, season) the three boards, the programs that count so far and your own entries
 *   classRace(viewerId, ids, named) the same boards for one class
 *   racer(id, viewerId)      one entry's numbers for /core/race (never its code)
 *
 * Grading, about twenty seconds: Yosys turns the design into gates (POST /board); those gates run programs made up for this
 * entry, then the season's eight; OpenSTA times the design with stand-in memories (POST /asic) and measures its area
 * without them. Names and faces follow the public-boards rule: under-18s show as "Student xxxx" with a default avatar.
 */
import { createHash, randomInt } from "node:crypto";
import { asicOnBackend, boardOnBackend } from "@/lib/backend";
import { checkAchievements } from "@/lib/achievements-server";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import { compile } from "@/lib/core/compile";
import { CPU_ORDER } from "@/lib/core/machine";
import { MAX_CPI, drive, expected, farProgram, finish, firstWrong, randomProgram, timingWrapper, type Wrong } from "@/lib/core/race";
import { BOARDS, HOUSE, RULES, counting, programsOf, score, seasonAt, type BoardId, type Measured, type Score } from "@/lib/core/season";
import type { BoardNetlist } from "@/lib/gate-sim";
import { designPolicyViolation } from "@/lib/grading";
import { ordinal } from "@/lib/leagues";
import { photoUrl } from "@/lib/photo";
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";
import { PRIVACY_SELECT, isMinor, publicName } from "@/lib/privacy";
import { hiddenRefs } from "@/lib/repo-server";
import { disasm } from "@/lib/riscv/iss";

export const MAX_CODE_CHARS = 60_000;
const RANDOM_PROGRAMS = 15;
/** The clock period the gates are sized for: shorter than any CPU here reaches, so every design is pushed as far as it goes. */
const PERIOD_NS = 2;
const RANKED_USER = { role: { not: "ADMIN" }, bannedAt: null };

const WIDTH: Record<string, ["input" | "output", number]> = {
  clk: ["input", 1], rst: ["input", 1], imem_addr: ["output", 32], imem_data: ["input", 32], dmem_addr: ["output", 32], dmem_wdata: ["output", 32],
  dmem_we: ["output", 1], dmem_rdata: ["input", 32], wb_en: ["output", 1], wb_rd: ["output", 5], wb_data: ["output", 32],
};

/** Why code can't be entered as it stands, or null. */
export function codeProblem(code: string): string | null {
  if (!code.trim()) return "There's no design to enter.";
  if (code.length > MAX_CODE_CHARS) return `The design is over ${MAX_CODE_CHARS / 1000} KB.`;
  const bare = code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " ");
  if (!/\bmodule\s+rv_cpu\b/.test(bare)) return "The design needs a module called rv_cpu.";
  if (/\bleague_(memory|timing)\b/.test(bare)) return "Names starting with league_ are taken by the timing setup.";
  if (/\(\*(?!\s*\))/.test(bare)) return "Attributes (* like this *) aren't allowed in an entry.";
  if (/\$readmem/.test(bare)) return "$readmem isn't allowed: the memories are outside the CPU.";
  return designPolicyViolation(code, []);
}

/** The ports rv_cpu must have, checked on the netlist, where they are what the synthesiser saw. */
export function portProblem(net: BoardNetlist): string | null {
  const wrong = Object.entries(WIDTH).filter(([name, [dir, width]]) => net.ports[name]?.direction !== dir || net.ports[name].bits.length !== width);
  if (wrong.length) return `rv_cpu's ports don't match. Check ${wrong.map(([name, [dir, width]]) => `${name} (${dir}, ${width} bit${width > 1 ? "s" : ""})`).join(", ")}. The top module must be rv_cpu.`;
  const extra = Object.keys(net.ports).filter((p) => !(p in WIDTH));
  return extra.length ? `rv_cpu has ports the league doesn't know: ${extra.join(", ")}.` : null;
}

const where = (words: readonly number[], pc: number) => disasm(words[(pc >>> 2) % 1024] ?? 0, pc);
/** A wrong answer in a sentence, naming the instruction. */
export function explainWrong(w: Wrong, words: readonly number[], program: string): string {
  if (!w.pc && w.what === "ending the program") return `${program}: it never finished. A CPU may take up to ${MAX_CPI} cycles an instruction.`;
  return `${program}: \`${where(words, w.pc)}\` at address 0x${w.pc.toString(16)} should give ${w.want}, and your CPU gave ${w.got}.`
    + (w.after !== undefined ? ` It comes right after \`${where(words, w.after)}\`, so check that jump too.` : "");
}

export type Entered =
  | { ok: false; stage: "design" | "programs" | "clock"; message: string }
  | { ok: true; id: string; measured: Measured; again: boolean; ranks: Record<BoardId, number>; entrants: number };

/** The server closes idle connections while a race keeps this process busy: one more try is enough. */
const again = async <T,>(call: () => Promise<{ status: number; data: T }>) => { try { return await call(); } catch { return call(); } };

export async function enter(userId: string, code: string): Promise<Entered> {
  const season = seasonAt(), codeHash = createHash("sha256").update(code.replace(/\s+/g, " ").trim()).digest("hex");
  const known = await prisma.coreEntry.findUnique({ where: { userId_season_rules_codeHash: { userId, season: season.id, rules: RULES, codeHash } } });
  if (known) return { ok: true, id: known.id, measured: { cycles: JSON.parse(known.cycles), mhz: known.mhz, areaUm2: known.areaUm2 }, again: true, ...(await places(season.id, userId)) };

  const bad = codeProblem(code);
  if (bad) return { ok: false, stage: "design", message: bad };
  const gates = await again(() => boardOnBackend(code));
  if (gates.status !== 200 && gates.status !== 422) throw new Error(`the simulator answered ${gates.status}`);
  if (!gates.data?.ok) return { ok: false, stage: "design", message: String(gates.data?.error ?? gates.data?.detail ?? "The design doesn't synthesise.").slice(0, 2000) };
  const ports = portProblem(gates.data);
  if (ports) return { ok: false, stage: "design", message: ports };

  let cpu;
  try { cpu = compile(gates.data, CPU_ORDER); } catch (err) { return { ok: false, stage: "design", message: err instanceof Error ? err.message : "The design can't be run." }; }
  if (cpu.slow) return { ok: false, stage: "design", message: "Every register must be clocked by the rising edge of clk itself: no falling edges, divided or gated clocks." };

  // Programs nobody has seen: made up for this entry, after one of far jumps.
  const seed = randomInt(1, 2 ** 31 - RANDOM_PROGRAMS);
  for (let i = 0; i <= RANDOM_PROGRAMS; i++) {
    const words = i ? randomProgram(seed + i) : farProgram(), want = expected(words), wrong = firstWrong(drive(cpu, words, want.steps * MAX_CPI), want);
    if (wrong) return { ok: false, stage: "programs", message: explainWrong(wrong, words, i ? `Test program ${i} of ${RANDOM_PROGRAMS}` : "The far jumps test") };
  }
  const cycles: Record<string, number> = {}, list = programsOf(season.id);
  for (const p of list) {
    const words = finish(p.src), want = expected(words), run = drive(cpu, words, want.steps * MAX_CPI), wrong = firstWrong(run, want);
    if (wrong) return { ok: false, stage: "programs", message: explainWrong(wrong, words, p.name) };
    cycles[p.id] = run.cycles;
  }

  const [timed, plain] = await Promise.all([`${code}\n${timingWrapper()}`, code].map((design_v) => again(() => asicOnBackend({ design_v, testbench_v: null, period_ns: PERIOD_NS, clock: "clk", sized: true }))));
  for (const [r, top] of [[timed, "league_timing"], [plain, "rv_cpu"]] as const) {
    if (r.status !== 200) throw new Error(`the ASIC flow answered ${r.status}`);
    // An older simulator ignores `sized` and would measure a different clock: no score is better than one that can't be compared.
    if (r.data?.ok && (!r.data.sized || r.data.top !== top)) throw new Error(`the ASIC flow measured ${r.data.top}, sized: ${r.data.sized}`);
    if (!r.data?.ok) return { ok: false, stage: "clock", message: String(r.data?.error ?? "The clock couldn't be measured.").slice(0, 2000) };
  }
  const mhz = Number(timed.data.timing?.fmaxMhz), areaUm2 = Number(plain.data.areaUm2);
  if (!(mhz > 0) || !(areaUm2 > 0)) return { ok: false, stage: "clock", message: "No clocked path was found. Is clk connected?" };

  const before = await ranked(season.id);
  const made = await prisma.coreEntry.create({ data: { userId, season: season.id, rules: RULES, code, codeHash, cycles: JSON.stringify(cycles), mhz, areaUm2, cells: Number(plain.data.cells) || 0 } });
  await tellOvertaken(userId, before.time, (await ranked(season.id)).time);
  await checkAchievements(userId);
  return { ok: true, id: made.id, measured: { cycles, mhz, areaUm2 }, again: false, ...(await places(season.id, userId)) };
}

// ── The boards ────────────────────────────────────────────────────────────────
const USER = { id: true, username: true, publicProfile: true, bannedAt: true, avatar: true, photoAt: true, ...PRIVACY_SELECT } as const;
const FACTS = { id: true, userId: true, cycles: true, mhz: true, areaUm2: true, createdAt: true } as const;
interface Placed { id: string; userId: string; measured: Measured; score: Score; at: number }

/** Every board as [best entry of each learner, best first]. Ties go to whoever was there first. */
async function ranked(season: number, only?: readonly string[]): Promise<Record<BoardId, Placed[]>> {
  const programs = programsOf(season).slice(0, counting(season));
  const rows = await prisma.coreEntry.findMany({ where: { season, rules: RULES, user: RANKED_USER, ...(only ? { userId: { in: [...only] } } : {}) }, select: FACTS });
  const all = rows.map((r): Placed => {
    const measured = { cycles: JSON.parse(r.cycles) as Record<string, number>, mhz: r.mhz, areaUm2: r.areaUm2 };
    return { id: r.id, userId: r.userId, measured, score: score(measured, programs), at: r.createdAt.getTime() };
  });
  return Object.fromEntries(BOARDS.map(({ id }) => {
    const best = new Map<string, Placed>();
    for (const e of [...all].sort((a, b) => a.score[id] - b.score[id] || a.at - b.at)) if (!best.has(e.userId)) best.set(e.userId, e);
    return [id, [...best.values()]];
  })) as Record<BoardId, Placed[]>;
}

async function places(season: number, userId: string) {
  const boards = await ranked(season);
  return { ranks: Object.fromEntries(BOARDS.map(({ id }) => [id, boards[id].findIndex((e) => e.userId === userId) + 1])) as Record<BoardId, number>, entrants: boards.time.length };
}

/** Tell the nearest few learners this entry just went past on Fastest. One unread note each: the latest place is what counts. */
async function tellOvertaken(userId: string, before: Placed[], after: Placed[]) {
  const was = new Map(before.map((e, i) => [e.userId, i + 1])), mine = after.findIndex((e) => e.userId === userId) + 1;
  const passed = after.map((e, i) => ({ id: e.userId, now: i + 1 })).filter((e) => e.now > mine && (was.get(e.id) ?? 0) < e.now && was.has(e.id)).slice(0, 5);
  if (!passed.length) return;
  const who = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, username: true, ...PRIVACY_SELECT } });
  for (const p of passed) {
    const title = `${who ? publicName(who) : "Someone"}'s CPU passed yours in the Core League. You're now ${ordinal(p.now)} on Fastest.`;
    const old = await prisma.notification.findFirst({ where: { userId: p.id, kind: "core", readAt: null }, select: { id: true } });
    await (old ? prisma.notification.update({ where: { id: old.id }, data: { title, createdAt: new Date() } })
               : prisma.notification.create({ data: { userId: p.id, kind: "core", href: "/core/league", title } })).catch(() => {});
  }
}

const LIMIT = 100;
const facts = (m: Measured, programs: readonly { id: string }[]) =>
  ({ mhz: m.mhz, areaUm2: m.areaUm2, cycles: Object.fromEntries(programs.map((p) => [p.id, m.cycles[p.id]])), ...score(m, programs) });

/** What every set of boards needs besides its rows: BitFlow's CPUs, and how many instructions the counted programs are. */
function marks(season: number) {
  const programs = programsOf(season).slice(0, counting(season));
  return { programs, steps: programs.reduce((n, p) => n + expected(finish(p.src)).steps, 0), house: HOUSE.map((h) => ({ id: h.id, name: h.name, about: h.about, ...facts(h, programs) })) };
}

/** The three boards as rows to show. A class: only its students (`only`), by username for its teachers (`named`). */
async function rows(season: number, viewerId: string | null, only?: readonly string[], named = false) {
  const [boards, hidden] = await Promise.all([ranked(season, only), hiddenRefs("user")]);
  const shown = (b: Placed[]) => b.map((e, i) => ({ ...e, rank: i + 1 })).filter((e) => e.rank <= LIMIT || e.userId === viewerId);
  const ids = [...new Set(BOARDS.flatMap(({ id }) => shown(boards[id]).map((e) => e.userId)))];
  const people = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: USER })).map((u) => [u.id, u]));
  const row = (id: BoardId) => (e: Placed & { rank: number }) => {
    const u = people.get(e.userId)!, you = u.id === viewerId, open = u.publicProfile && !isMinor(u) && !hidden.has(u.id);
    return {
      key: e.id, rank: e.rank, name: named ? u.username : publicName(u, viewerId), profile: open, you, avatar: encodeAvatar(avatarFor(u, viewerId)),
      photo: u.photoAt && (you || open) ? photoUrl(u.username, u.photoAt) : null,
      value: e.score[id], mhz: e.measured.mhz, total: e.score.total,
    };
  };
  return Object.fromEntries(BOARDS.map(({ id }) => [id, shown(boards[id]).map(row(id))])) as Record<BoardId, ReturnType<ReturnType<typeof row>>[]>;
}
export type Boards = Awaited<ReturnType<typeof rows>>;

/** For a visitor (no viewer) this comes from the cache, lib/public-cache.ts. */
export const league = (viewerId: string | null, wanted?: number) =>
  viewerId ? leagueFor(viewerId, wanted) : publicRead("people", ["core", String(seasonAt().id), String(seasonAt().week), String(wanted ?? "")], () => leagueFor(viewerId, wanted));
async function leagueFor(viewerId: string | null, wanted?: number) {
  const now = seasonAt(), season = wanted && wanted >= 1 && wanted < now.id ? wanted : now.id, count = counting(season), list = programsOf(season), { programs, steps, house } = marks(season);
  const mine = viewerId ? await prisma.coreEntry.findMany({ where: { userId: viewerId, season, rules: RULES }, orderBy: { createdAt: "desc" }, select: FACTS, take: 20 }) : [];
  return {
    season: season === now.id ? now : { ...now, id: season, week: count, nextAt: null, endsAt: new Date(Date.parse(now.startsAt) - (now.id - season - 1) * 56 * 86_400_000).toISOString() },
    current: now.id, steps,
    programs: list.map((p, i) => (i < count ? { id: p.id, name: p.name, about: p.about } : null)),
    boards: await rows(season, viewerId), house,
    mine: mine.map((e) => ({ id: e.id, at: e.createdAt.toISOString(), ...facts({ cycles: JSON.parse(e.cycles), mhz: e.mhz, areaUm2: e.areaUm2 }, programs) })),
  };
}
export type League = Awaited<ReturnType<typeof league>>;

/** The current season's boards for the students of one class. */
export async function classRace(viewerId: string, students: readonly string[], named: boolean) {
  const { id, week } = seasonAt(), { steps, house } = marks(id);
  const [boards, mine] = await Promise.all([rows(id, viewerId, students, named), prisma.coreEntry.findFirst({ where: { userId: viewerId, season: id, rules: RULES }, orderBy: { createdAt: "desc" }, select: { id: true } })]);
  return { boards, steps, house, mine: mine?.id ?? null, season: id, counts: week };
}
export type ClassRace = Awaited<ReturnType<typeof classRace>>;

export interface Racer { id: string; name: string; house: boolean; you: boolean; mhz: number; areaUm2: number; cycles: Record<string, number>; season: number }
/** One side of a race: a house CPU or an entry whose owner is still on the boards. Only programs that count are told. */
export async function racer(id: string, viewerId: string | null): Promise<Racer | null> {
  const h = HOUSE.find((x) => x.id === id);
  if (h) return { id, name: h.name, house: true, you: false, mhz: h.mhz, areaUm2: h.areaUm2, cycles: h.cycles, season: seasonAt().id };
  const e = await prisma.coreEntry.findFirst({ where: { id, rules: RULES, user: RANKED_USER }, select: { ...FACTS, season: true, user: { select: USER } } });
  if (!e) return null;
  const cycles = JSON.parse(e.cycles) as Record<string, number>;
  return { id, name: publicName(e.user, viewerId), house: false, you: e.userId === viewerId, mhz: e.mhz, areaUm2: e.areaUm2, season: e.season,
           cycles: Object.fromEntries(programsOf(e.season).slice(0, counting(e.season)).map((p) => [p.id, cycles[p.id]])) };
}
