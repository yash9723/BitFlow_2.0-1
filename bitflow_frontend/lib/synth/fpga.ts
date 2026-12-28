/**
 * lib/synth/fpga.ts — build a bitstream for a real board: Yosys synth_<family> →
 * pin assignment from port names (lib/synth/boards.ts) → nextpnr place & route →
 * the family's packer (icepack / ecppack / gowin_pack). Takes the YoWASP tools as
 * arguments, so it runs in the browser (lib/synth/fpga-worker.ts) or Node
 * (scripts/bitstream.check.ts). Versions: Yosys 0.52, nextpnr-ice40/ecp5 0.7,
 * nextpnr-himbaechel-gowin 0.10 with apicula 0.31.
 */
import { BOARDS, CONSTRAINT_FORMAT, assignmentsFrom, boardPins, pinout, type Assignment, type Board, type BoardId, type Family, type PortInfo } from "./boards";
import { parseConstraints, validateConstraints, type ConstraintFormat } from "./constraints";
import { type PnrSummary, pnrSummary } from "./pnr";
import type { RunYosys } from "./run";
import { CHIPS, chipDesign, type ChipDesign, type ChipKind } from "../lab/chip";

/** runNextpnr / runPack: nextpnr-<family> and icepack, ecppack or gowin_pack. */
export interface FpgaTools { runYosys: RunYosys; runNextpnr: RunYosys; runPack: RunYosys }

/** On failure, the assignments and ports when the design got that far (for the constraints editor). */
type Failure = { ok: false; error: string; assignments?: Assignment[]; ports?: Record<string, PortInfo> };

export type BitstreamResult =
  | Failure
  | { ok: true; top: string; ports: Record<string, PortInfo>; bin: Uint8Array; file: string; constraints: string; format: ConstraintFormat;
      assignments: Assignment[]; notes: string[];
      fmaxMhz: number | null; utilization: Record<string, { used: number; available: number }>;
      /** Placement and critical paths for the floorplan (components/Floorplan.tsx); iCE40 only. */
      pnr: PnrSummary | null };

export type ExportPins =
  | Failure
  | { ok: true; top: string; ports: Record<string, PortInfo>; constraints: string; format: ConstraintFormat; assignments: Assignment[]; notes: string[] };

const decode = (v: unknown) => (typeof v === "string" ? v : v instanceof Uint8Array ? new TextDecoder().decode(v) : "");

/** Run one tool; on a non-zero exit, the error lines it printed. */
async function tool(run: RunYosys, args: string[], files: Record<string, string | Uint8Array>, keep: (line: string) => boolean) {
  let log = "";
  const sink = (b: Uint8Array | null) => { if (b) log += new TextDecoder().decode(b); };
  try {
    return { ok: true as const, files: (await run(args, files, { stdout: sink, stderr: sink })) ?? {} };
  } catch (err: any) {
    if (typeof err?.code !== "number") throw err;
    const lines = log.split("\n").filter(keep);
    return { ok: false as const, error: (lines.length ? lines : log.trim().split("\n")).slice(-8).join("\n") || `exit code ${err.code}` };
  }
}

const SYNTH: Record<Family, string> = {
  ice40: "synth_ice40 -json top.json", ecp5: "synth_ecp5 -json top.json", gowin: "synth_gowin -json top.json",
  xilinx: "proc; write_json top.json", intel: "proc; write_json top.json",   // export only: just the ports
};

/** Yosys's netlist of a module, as far as driveLights needs it. */
interface Mod { ports: Record<string, { direction: string; bits: (number | string)[] }>; cells: Record<string, any>; netnames?: Record<string, { bits: (number | string)[] }> }
/**
 * On an iCE40UP5K whose RGB LED has no resistors, put the chip's light driver (SB_RGBA_DRV, 4 mA) between the design and pins 39-41.
 * The pins stay active low, as the design sees them: it writes 0 and the driver pulls current. Changes `mod`; designs with a driver of their own are left alone.
 */
export function driveLights(mod: Mod, assignments: Pick<Assignment, "port" | "pin">[]) {
  if (Object.values(mod.cells).some((c) => c.type === "SB_RGBA_DRV")) return;
  const wires = [...Object.values(mod.ports), ...Object.values(mod.netnames ?? {})].flatMap((n) => n.bits).concat(Object.values(mod.cells).flatMap((c) => Object.values<(number | string)[]>(c.connections).flat()));
  let next = 1 + wires.reduce<number>((top, w) => (typeof w === "number" && w > top ? w : top), 1);
  const on: Record<string, (number | string)[]> = { CURREN: ["1"], RGBLEDEN: ["1"], RGB0PWM: ["0"], RGB1PWM: ["0"], RGB2PWM: ["0"] }; let used = false;
  for (const { port, pin } of assignments) {
    const n = ["39", "40", "41"].indexOf(pin), [, name, bit = "0"] = /^([^[]+)(?:\[(\d+)\])?$/.exec(port) ?? [], p = mod.ports[name];
    if (n < 0 || p?.direction !== "output") continue;
    const lit = next++, pad = next++; used = true;
    mod.cells[`bitflow_light${n}`] = { hide_name: 0, type: "SB_LUT4", parameters: { LUT_INIT: "0101010101010101" }, attributes: {}, port_directions: { I0: "input", I1: "input", I2: "input", I3: "input", O: "output" },
      connections: { I0: [p.bits[+bit]], I1: ["0"], I2: ["0"], I3: ["0"], O: [lit] } };
    p.bits = p.bits.map((b, i) => (i === +bit ? pad : b)); on[`RGB${n}PWM`] = [lit]; on[`RGB${n}`] = [pad];
  }
  if (used) mod.cells.bitflow_light_driver = { hide_name: 0, type: "SB_RGBA_DRV", attributes: {}, connections: on, port_directions: Object.fromEntries(Object.keys(on).map((k) => [k, /^RGB\d$/.test(k) ? "output" : "input"])),
    parameters: { CURRENT_MODE: "0b0", RGB0_CURRENT: "0b000001", RGB1_CURRENT: "0b000001", RGB2_CURRENT: "0b000001" } };
}

/**
 * Synthesize and assign pins: the top module, its netlist and the board's constraints, either
 * from port names or `custom` (hand-edited, checked against the design's ports first).
 */
async function synthAndPins(runYosys: RunYosys, boardId: BoardId, design: string, custom?: string) {
  const synth = await tool(runYosys, ["-q", "-p", `read_verilog -sv design.v; hierarchy -auto-top; ${SYNTH[BOARDS[boardId].family]}`],
    { "design.v": design }, (l) => /ERROR/.test(l));
  if (!synth.ok) return synth;
  const json = decode(synth.files["top.json"]);
  const netlist = JSON.parse(json || "{}");
  const [top, mod] = Object.entries<any>(netlist.modules ?? {}).find(([, m]) => m.attributes?.top) ?? [];
  if (!top) return { ok: false as const, error: "No top module found." };
  const ports: Record<string, PortInfo> = Object.fromEntries(
    Object.entries<any>(mod.ports ?? {}).map(([n, p]) => [n, { direction: p.direction, width: p.bits.length }]));
  const pins = custom === undefined ? pinout(boardId, ports) : customPins(boardId, ports, custom);
  if (pins.error) return { ok: false as const, error: pins.error, assignments: pins.assignments, ports };
  if (BOARDS[boardId].bareRgbLed) { driveLights(mod, pins.assignments); return { ok: true as const, top, json: JSON.stringify(netlist), pins, ports }; }
  return { ok: true as const, top, json, pins, ports };
}

function customPins(boardId: BoardId, ports: Record<string, PortInfo>, text: string) {
  const board = BOARDS[boardId];
  const format = CONSTRAINT_FORMAT[board.family];
  const { entries } = parseConstraints(format, text);
  const issues = validateConstraints(board, boardPins(board), ports, entries);
  const say = (i: (typeof issues)[number]) => (i.line !== undefined ? `Line ${i.line + 1}: ` : "") + i.message;
  const errors = issues.filter((i) => i.level === "error");
  return {
    assignments: assignmentsFrom(board, entries), format, constraints: text,
    error: errors.length ? errors.map(say).join("\n") : null,
    notes: issues.filter((i) => i.level === "warning").map(say),
  };
}

/** Place, route and pack for one family: the tool runs and the bitstream file they produce. */
function flow(board: Board, constraints: string): { nextpnr: string[]; files: Record<string, string>; routed: string; pack: string[]; out: string } {
  const common = ["--freq", String(board.clockMhz), "--report", "report.json", "--timing-allow-fail", "--seed", "1", "-q"];
  switch (board.family) {
    case "ice40": return {
      nextpnr: [...board.nextpnr, "--json", "top.json", "--pcf", "top.pcf", "--asc", "top.asc", "--write", "placed.json", ...common],
      files: { "top.pcf": constraints }, routed: "top.asc", pack: ["top.asc", "top.bin"], out: "top.bin" };
    case "ecp5": return {
      nextpnr: [...board.nextpnr, "--json", "top.json", "--lpf", "top.lpf", "--textcfg", "top.config", ...common],
      files: { "top.lpf": constraints }, routed: "top.config", pack: ["--compress", "top.config", "top.bit"], out: "top.bit" };
    default: return {
      nextpnr: ["--json", "top.json", "--write", "pnr.json", ...board.nextpnr, "--vopt", "cst=top.cst", ...common],
      files: { "top.cst": constraints }, routed: "pnr.json", pack: ["-d", board.chip, "-o", "top.fs", "pnr.json"], out: "top.fs" };
  }
}

export async function buildBitstream(tools: FpgaTools, boardId: BoardId, design: string, custom?: string): Promise<BitstreamResult> {
  const board = BOARDS[boardId];
  const s = await synthAndPins(tools.runYosys, boardId, design, custom);
  if (!s.ok) return s;
  const f = flow(board, s.pins.constraints);

  const pnr = await tool(tools.runNextpnr, f.nextpnr, { "top.json": s.json, ...f.files }, (l) => l.startsWith("ERROR"));
  if (!pnr.ok) return pnr;
  const pack = await tool(tools.runPack, f.pack, { [f.routed]: decode(pnr.files[f.routed]) }, () => true);
  if (!pack.ok) return pack;
  const out = pack.files[f.out];
  const bin = typeof out === "string" ? new TextEncoder().encode(out) : out;   // gowin_pack writes text
  if (!(bin instanceof Uint8Array) || bin.length === 0) return { ok: false, error: "The packer produced no bitstream." };

  const report = JSON.parse(decode(pnr.files["report.json"]) || "{}");
  const summary = pnrSummary(report, JSON.parse(decode(pnr.files["placed.json"]) || "{}"), board.grid ?? { width: 0, height: 0 });
  return {
    ok: true, top: s.top, ports: s.ports, bin, file: `${s.top}.${f.out.split(".")[1]}`, constraints: s.pins.constraints, format: s.pins.format,
    assignments: s.pins.assignments, notes: s.pins.notes,
    utilization: summary.utilization, fmaxMhz: summary.fmax[0]?.mhz ?? null, pnr: board.grid ? summary : null,
  };
}

/** `tooBig`: what Yosys made of it, to place on a bigger chip without doing that again. */
export type ChipResult = { ok: true; design: ChipDesign } | { ok: false; error: string; tooBig?: string };
/** How many logic cells a mapped design takes, near enough: a table, a flip-flop it alone feeds and a carry can share one. */
function cellsNeeded(top: any): number {
  const cells = Object.values<any>(top?.cells ?? {}), uses = new Map<unknown, number>(), tables = new Set<unknown>(), carried = new Set<unknown>();
  let n = 0;
  for (const c of cells) for (const [pin, bits] of Object.entries<any[]>(c.connections)) if (c.port_directions?.[pin] !== "output") for (const b of bits) uses.set(b, (uses.get(b) ?? 0) + 1);
  for (const c of cells) if (c.type === "SB_LUT4") { n++; tables.add(c.connections.O?.[0]); carried.add(c.connections.I3?.[0]); }
  for (const c of cells) if (/^SB_DFF/.test(c.type)) { const d = c.connections.D?.[0]; if (!tables.has(d) || uses.get(d) !== 1) n++; } else if (c.type === "SB_CARRY" && !carried.has(c.connections.CI?.[0])) n++;
  return n;
}
/** User pins of each package. */
const PINS: Record<ChipKind["id"], number> = { hx1k: 95, hx8k: 206 };
const PACKAGE: Record<ChipKind["id"], string[]> = { hx1k: ["--hx1k", "--package", "tq144"], hx8k: ["--hx8k", "--package", "ct256"] };

/** Place and route a design for the Board Lab's chip view: any pins will do, and memories become flip-flops so that every cell can be shown. `mapped`: a `tooBig` from a smaller chip. */
export async function placeChip(tools: Pick<FpgaTools, "runYosys" | "runNextpnr">, chip: ChipKind["id"], design: string, step: (text: string) => void = () => {}, mapped = ""): Promise<ChipResult> {
  if (!mapped) step("Turning your Verilog into logic cells");
  const synth = mapped ? null : await tool(tools.runYosys, ["-q", "-p", "read_verilog -sv design.v; hierarchy -auto-top; synth_ice40 -nobram -json top.json"], { "design.v": design }, (l) => /ERROR/.test(l));
  if (synth && !synth.ok) return synth;
  const json = synth ? decode(synth.files["top.json"]) : mapped, top: any = Object.values<any>(JSON.parse(json).modules).find((m) => m.attributes?.top);
  const ports = Object.fromEntries(Object.entries<any>(top?.ports ?? {}).map(([n, p]) => [n, { direction: String(p.direction), width: p.bits.length as number }]));
  // Counted first: nextpnr doesn't say a design is too big, it crashes. A chip can't be packed to the last cell either.
  const need = cellsNeeded(top), pins = Object.values(ports).reduce((s, p) => s + p.width, 0), full = Math.floor(CHIPS[chip].cells * 0.95);
  if (need > full || pins > PINS[chip]) return { ok: false, tooBig: json, error: need > full ? `This design needs about ${need.toLocaleString("en")} logic cells, and the ${CHIPS[chip].name} has ${CHIPS[chip].cells.toLocaleString("en")}.` : `This design has ${pins} pins, and the ${CHIPS[chip].name} has ${PINS[chip]}.` };
  step(`Placing and wiring about ${need.toLocaleString("en")} logic cells on an ${CHIPS[chip].name}`);
  const pnr = await tool(tools.runNextpnr, [...PACKAGE[chip], "--json", "top.json", "--write", "placed.json", "--report", "report.json", "--seed", "1", "--timing-allow-fail", "--pcf-allow-unconstrained", "-q"], { "top.json": json }, (l) => l.startsWith("ERROR"));
  if (!pnr.ok) return pnr;
  try {
    return { ok: true, design: chipDesign(JSON.parse(decode(pnr.files["placed.json"])), JSON.parse(decode(pnr.files["report.json"]) || "{}"), ports, CHIPS[chip], design) };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** For boards built with the vendor's tools (Xilinx, Intel): the top module and its pin constraints. */
export async function portsForExport(runYosys: RunYosys, boardId: BoardId, design: string, custom?: string): Promise<ExportPins> {
  const s = await synthAndPins(runYosys, boardId, design, custom);
  if (!s.ok) return s;
  return { ok: true, top: s.top, ports: s.ports, constraints: s.pins.constraints, format: s.pins.format, assignments: s.pins.assignments, notes: s.pins.notes };
}
