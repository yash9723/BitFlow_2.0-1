/**
 * lib/chip/server.ts — the Living Chip on the server (what a tile is: tile.ts, what may be one: rules.ts).
 *   begin(request, userId, name, code)   check it, then start its layout like any other (lib/layout-start.ts: same limits)
 *   finish(jobId, userId, name, code)    the layout is done: read its cells and put them on the chip
 *   chip(viewer)                         every tile on show, BitFlow's first
 *
 * A tile's cells come from the layout machine, never from the browser, and only if every sign-off check passed and they behave
 * like the code. Names follow the public-boards rule: under-18s show as "Student xxxx", and so do
 * their tiles, whatever they called them.
 */
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { boardOnBackend } from "@/lib/backend";
import { tileId } from "@/lib/chip/id";
import { CHECKED_MS, PERIOD_NS, TOP, checkTile, codeProblem, nameProblem } from "@/lib/chip/rules";
import { TILE_UM, readTile, toNet, type Tile } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";
import type { BoardNetlist } from "@/lib/gate-sim";
import { designPolicyViolation } from "@/lib/grading";
import { layoutFetch, layoutVerdict } from "@/lib/layout";
import { startLayout, type Started } from "@/lib/layout-start";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT, isMinor, publicName } from "@/lib/privacy";
import { isStaff } from "@/lib/admin-rules";
import { hiddenRefs, type Viewer } from "@/lib/repo-server";
import HOUSE from "./house.json";

export interface HouseTile { id: string; name: string; note: string; weight: number; cells: number; areaUm2: number; tile: string }
export const house = HOUSE as HouseTile[];
/** ponytail: one answer holds the whole chip; past this many tiles, send only the ones in view. */
export const MAX_SHOWN = 200;
/** Real cells: a design at the size limit becomes about 700, clock tree and buffers included. */
const MAX_CELLS = 1000;

export const pack = (tile: Tile) => gzipSync(JSON.stringify(tile), { level: 9 }).toString("base64");
export const unpack = (text: string): Tile => JSON.parse(gunzipSync(Buffer.from(text, "base64")).toString("utf8"));
const no = (status: number, error: string, busy = false) => ({ ok: false as const, status, error, busy });
type No = ReturnType<typeof no>;

async function gatesOf(code: string): Promise<{ ok: true; net: BoardNetlist; weight: number } | No> {
  const bad = codeProblem(code) ?? designPolicyViolation(code, []);
  if (bad) return no(422, bad);
  const made = await boardOnBackend(code).catch(() => boardOnBackend(code));      // the server closes idle connections: one more try is enough
  if (made.status !== 200 && made.status !== 422) throw new Error(`the simulator answered ${made.status}`);
  if (!made.data?.ok) return no(422, String(made.data?.error ?? made.data?.detail ?? "The design doesn't synthesise.").slice(0, 2000));
  const net = { ports: made.data.ports, cells: made.data.cells }, c = checkTile(net);
  return c.ok ? { ok: true, net, weight: c.weight } : no(422, c.error);
}

const hash = (code: string) => createHash("sha256").update(code).digest("hex");
const passKey = (userId: string, code: string) => `chip-ok:${userId}:${hash(code)}`;
/** Whether this learner's exact code passed the checks a moment ago: someone waiting for a turn asks every few seconds. */
export const passed = async (userId: string, code: string) => ((await prisma.rateLimit.findUnique({ where: { key: passKey(userId, code) } }))?.resetAt ?? 0) > new Date();

export async function begin(request: Request, userId: string, name: string, code: string): Promise<Started | No> {
  const bad = nameProblem(name);
  if (bad) return no(422, bad);
  if (!(await passed(userId, code))) {
    const g = await gatesOf(code);
    if (!g.ok) return g;
    const key = passKey(userId, code), row = { count: 1, resetAt: new Date(Date.now() + CHECKED_MS) };
    await prisma.rateLimit.upsert({ where: { key }, create: { key, ...row }, update: row });
  }
  return startLayout(request, userId, { verilog: code, top: TOP, clock: "clk", period_ns: PERIOD_NS, platform: "sky130hd", overrides: { DIE_AREA: `0 0 ${TILE_UM} ${TILE_UM}` } });
}

/** Where a laid-out tile first differs from its design, or null: the same inputs, `cycles` clock cycles, starting from reset. */
export function differs(tile: Tile, design: BoardNetlist, cycles = 5000): number | null {
  const a = compile(toNet(tile)), b = compile(design); let seed = 7;
  for (let i = 0; i < cycles; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const rst = i < 3 || seed % 211 === 0 ? 1 : 0, v = seed >> 8 & 255;
    for (const s of [a, b]) { s.set.rst(rst); s.set.in(v); s.settle(0); }
    if (i > 1 && a.get.out() !== b.get.out()) return i;      // before the first reset has been clocked in, registers may differ
    a.clock(); b.clock();
  }
  return null;
}

export type Finished = { ok: true; id: string } | No;
export async function finish(jobId: string, userId: string, name: string, code: string): Promise<Finished> {
  const bad = nameProblem(name);
  if (bad) return no(422, bad);
  // The machine forgets a finished layout soon after nobody asks: get the files first.
  const text = async (path: string) => { const r = await layoutFetch(path, userId); if (!r.ok) throw new Error(`${path.split("/").pop()}: ${r.status}`); return r.text(); };
  const [job, nl, def] = await Promise.all([text(`/jobs/${jobId}`).then(JSON.parse), text(`/jobs/${jobId}/files/final.nl.v`), text(`/jobs/${jobId}/files/final.def`)]);
  if (job.state !== "done") return no(409, "That layout isn't finished.");
  const verdict = layoutVerdict(job.results);
  if (!verdict.clean) return no(422, verdict.message!.replace(/^Not ranked: /, "It can't go on the chip: "));
  const g = await gatesOf(code);
  if (!g.ok) return g;
  let tile: Tile; try { tile = readTile(nl, def); } catch (e) { return no(422, e instanceof Error ? e.message : "The layout couldn't be read."); }
  if (tile.cells.length > MAX_CELLS || differs(tile, g.net) !== null) return no(422, "The finished layout doesn't behave like this code. Lay it out again.");

  const data = { name, code, codeHash: hash(code), tile: pack(tile), weight: g.weight, cells: tile.cells.length, areaUm2: verdict.area, slackNs: verdict.slack }, id = tileId(userId);
  // The same place and the same id as the learner's last tile, so open reports follow them to a new one; ones staff closed don't.
  await prisma.contentReport.deleteMany({ where: { kind: "tile", ref: id, dismissedAt: { not: null } } });
  if ((await prisma.chipTile.updateMany({ where: { userId }, data: { ...data, createdAt: new Date() } })).count) return { ok: true, id };
  for (let tries = 0; ; tries++) {
    const taken = new Set((await prisma.chipTile.findMany({ select: { slot: true } })).map((t) => t.slot));
    let slot = house.length; while (taken.has(slot)) slot++;
    try { await prisma.chipTile.create({ data: { ...data, id, userId, slot } }); return { ok: true, id }; }
    catch (e) { if (tries >= 3 || (e as { code?: string }).code !== "P2002") throw e; }      // someone took that place a moment ago
  }
}

/** A tile's name as others see it: what an under-18 typed is shown to nobody else, staff included. */
export const nameFor = (name: string, owner: Parameters<typeof publicName>[0], viewerId: string | null) => (owner.id !== viewerId && isMinor(owner) ? `${publicName(owner, viewerId)}'s tile` : name);
export const remove = (userId: string) => prisma.chipTile.deleteMany({ where: { userId } });

export interface OnChip { id: string; slot: number; name: string; note: string | null; owner: string; profile: string | null; house: boolean; you: boolean; /** Off the chip for everyone but its owner and staff, until staff have looked at its reports. */ hidden: boolean; weight: number; cells: number; areaUm2: number | null; tile: string }
export async function chip(viewer: Viewer): Promise<{ tiles: OnChip[]; mine: { name: string; code: string } | null }> {
  const viewerId = viewer?.id ?? null, staff = isStaff(viewer?.role), off = (r: { id: string; userId: string }) => badTiles.has(r.id) || badUsers.has(r.userId);
  const [rows, badTiles, badUsers] = await Promise.all([
    prisma.chipTile.findMany({ where: { user: { bannedAt: null } }, orderBy: { slot: "asc" }, take: MAX_SHOWN - house.length, include: { user: { select: { id: true, username: true, publicProfile: true, ...PRIVACY_SELECT } } } }),
    hiddenRefs("tile"), hiddenRefs("user"),
  ]);
  const mine = viewerId ? await prisma.chipTile.findUnique({ where: { userId: viewerId }, select: { name: true, code: true } }) : null;
  return {
    mine,
    tiles: [
      ...house.map((h, slot) => ({ id: h.id, slot, name: h.name, note: h.note, owner: "BitFlow", profile: null, house: true, you: false, hidden: false, weight: h.weight, cells: h.cells, areaUm2: h.areaUm2, tile: h.tile })),
      ...rows.filter((r) => r.userId === viewerId || staff || !off(r)).map((r) => ({
        id: r.id, slot: r.slot, name: nameFor(r.name, r.user, viewerId), note: null, owner: publicName(r.user, viewerId), profile: r.user.publicProfile && !isMinor(r.user) ? r.user.username : null,
        house: false, you: r.userId === viewerId, hidden: off(r), weight: r.weight, cells: r.cells, areaUm2: r.areaUm2, tile: r.tile,
      })),
    ],
  };
}
