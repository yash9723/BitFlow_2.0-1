/**
 * lib/live/map.ts — Verilog to real SkyWater cells, with the Yosys the site already runs in the browser (lib/synth/worker.ts). ABC gets the
 * cells' functions from lib/chip/cells.json as a genlib, and dfflibmap the three registers as a small liberty file.
 * Pure: the caller brings Yosys. Self-check: scripts/live-chip.check.ts.
 */
import { CELLS, pinsOf, widthOf } from "@/lib/chip/tile";
import type { RunYosys } from "@/lib/synth/run";
import { SHAPES } from "./grid";

const REGISTERS = ["dfxtp", "dfrtp", "dfstp"], SKIP = /^(clk|dly|bufinv|probe|macro|lpflow|einv|ebuf|conb)/;
/** The smallest size of a cell that the router can reach every pin of. */
const drive = (kind: string) => ["1", "2", "4"].find((d) => CELLS[kind]?.w[d] && SHAPES[`${kind}_${d}`]);
const logic = Object.keys(CELLS).filter((k) => !SKIP.test(k) && !CELLS[k].ff && !CELLS[k].latch && !CELLS[k].gate && Object.keys(CELLS[k].o).length === 1 && CELLS[k].i.length > 0 && CELLS[k].i.length <= 5 && drive(k));

/** ABC's list of gates: name, size, function. Every pin counts as equally slow, so it goes for little area (amap); its own recipe is for timing, which a live chip doesn't check. */
export const GENLIB = ["GATE _const0_ 0 z=CONST0;", "GATE _const1_ 0 z=CONST1;", ...logic.map((k) => { const [out, f] = Object.entries(CELLS[k].o)[0], w = widthOf(k, drive(k)!); return `GATE ${k}_${drive(k)} ${w.toFixed(2)} ${out}=${f.replace(/&/g, "*").replace(/\|/g, "+")}; PIN * UNKNOWN 1 999 ${(0.7 + w / 10).toFixed(2)} 0.1 ${(0.7 + w / 10).toFixed(2)} 0.1`; })].join("\n") + "\n";
export const LIBERTY = `library(live) {\n${REGISTERS.map((k) => { const c = CELLS[k], f = c.ff!; return `cell(${k}_${drive(k)}) { area : ${widthOf(k, drive(k)!)}; ff(${f.q}) { clocked_on : "${f.clocked_on}"; next_state : "${f.next_state}"; ${f.clear ? `clear : "${f.clear}";` : ""} ${f.preset ? `preset : "${f.preset}";` : ""} } ${c.i.map((p) => `pin(${p}) { direction : input; }`).join(" ")} pin(Q) { direction : output; function : "IQ"; } }`; }).join("\n")}\n}\n`;
const SCRIPT = `read_verilog -sv design.v
synth -auto-top -flatten -noabc
zinit
dfflibmap -liberty regs.lib
opt
abc -genlib gates.genlib -script +strash;ifraig;scorr;dc2;strash;dch,-f;amap
hilomap -hicell conb_1 HI -locell conb_1 LO
opt_clean -purge
write_json cells.json
`;

export interface Mapped {
  /** Each cell: its kind and size, a net on every pin (in the order of pinsOf), and a name that stays the same when the rest of the design changes. */
  cells: { kind: string; drive: string; nets: number[]; name: string }[];
  ports: Record<string, { direction: "input" | "output"; bits: number[] }>; nets: number; top: string; clock: number | null;
}
const text = (v: unknown) => (typeof v === "string" ? v : v instanceof Uint8Array ? new TextDecoder().decode(v) : "");

export async function toCells(run: RunYosys, design: string): Promise<({ ok: true } & Mapped) | { ok: false; error: string }> {
  let said = ""; const sink = (b: Uint8Array | null) => { if (b) said += new TextDecoder().decode(b); };
  let files; try { files = await run(["-q", "-s", "run.ys"], { "design.v": design, "run.ys": SCRIPT, "gates.genlib": GENLIB, "regs.lib": LIBERTY }, { stdout: sink, stderr: sink }); }
  catch (err: any) { if (typeof err?.code !== "number") throw err; return { ok: false, error: said.trim().split("\n").filter((l) => l.trim()).slice(-6).join("\n") || "Yosys couldn't read this." }; }
  const modules = JSON.parse(text((files as any)?.["cells.json"]) || "{}").modules ?? {}, found = Object.entries<any>(modules).find(([, m]) => m.attributes?.top) ?? Object.entries<any>(modules)[0];
  if (!found) return { ok: false, error: "There's no module here yet." };
  const [top, m] = found, ids = new Map<number, number>(), net = (b: number | string) => { if (typeof b === "string") return b === "1" ? 1 : 0; if (!ids.has(b)) ids.set(b, ids.size + 2); return ids.get(b)!; };
  const ports: Mapped["ports"] = {}; for (const [n, p] of Object.entries<any>(m.ports ?? {})) { if (p.direction === "inout") return { ok: false, error: `${n} is an inout. The live chip has inputs and outputs only.` }; ports[n] = { direction: p.direction, bits: p.bits.map(net) }; }
  const cells: Mapped["cells"] = []; let clock: number | null = null;
  for (const [name, c] of Object.entries<any>(m.cells ?? {})) {
    if (c.type === "$scopeinfo") continue;
    const at = c.type.lastIndexOf("_"), kind = c.type.slice(0, at), size = c.type.slice(at + 1);
    if (!SHAPES[c.type]) return { ok: false, error: /LATCH/.test(c.type) ? "This makes a latch: a value held without a clock. Give every branch a value, and make sure each register changes somewhere besides its reset." : `The live chip has no cell for ${c.type}.` };
    const nets = pinsOf(kind).map((p) => { const b = c.connections[p]?.[0]; return b !== undefined ? net(b) : p in CELLS[kind].o ? net(-1 - ids.size) : 0; });      // an output nobody reads still drives a net of its own
    if (CELLS[kind].ff) { const k = nets[pinsOf(kind).indexOf("CLK")]; if (clock !== null && clock !== k) return { ok: false, error: "The live chip runs every register on the rising edge of one clock." }; clock = k; }
    cells.push({ kind, drive: size, nets, name });
  }
  if (clock !== null && !Object.values(ports).some((p) => p.direction === "input" && p.bits.includes(clock!))) return { ok: false, error: "The live chip runs every register on the rising edge of one clock that comes in from outside." };
  nameCells(cells, ports, m.netnames ?? {}, ids);
  return { ok: true, cells, ports, nets: ids.size + 2, top, clock };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
/** Names that survive an edit: a register is called after its signal, and any other cell after what it does with which names. */
function nameCells(cells: Mapped["cells"], ports: Mapped["ports"], netnames: Record<string, any>, ids: Map<number, number>) {
  const net = new Map<number, string>([[0, "0"], [1, "1"]]), driver = new Map<number, number>(), after = (i: number) => cells[i].nets.slice(CELLS[cells[i].kind].i.length);
  cells.forEach((_, i) => after(i).forEach((n) => driver.set(n, i)));
  const said = Object.entries<any>(netnames).filter(([, n]) => !n.hide_name).flatMap(([name, n]) => (n.bits as (number | string)[]).flatMap((b, k): [number, string][] => (typeof b === "number" && ids.has(b) ? [[ids.get(b)!, `${name}[${k}]`]] : []))).sort((a, b) => a[1].length - b[1].length);
  const known = new Map<number, string>(); for (const [n, name] of said) if (!known.has(n)) known.set(n, name);
  for (const [name, p] of Object.entries(ports)) if (p.direction === "input") p.bits.forEach((n, k) => net.set(n, `${name}[${k}]`));
  // a register that starts at 1 is kept upside down, and its signal comes after an inverter
  const turned = new Map<number, string>(); cells.forEach((c) => { if (c.kind === "inv" && known.has(c.nets[1])) turned.set(c.nets[0], known.get(c.nets[1])!); });
  cells.forEach((c, i) => { if (CELLS[c.kind].ff) { const q = after(i)[0]; c.name = known.get(q) ?? (turned.has(q) ? `!${turned.get(q)}` : `ff${i}`); net.set(q, c.name); } });
  const nameOf = (n: number, depth: number): string => { const have = net.get(n); if (have) return have; const i = driver.get(n); if (i === undefined || depth > 400) return "?"; name(i, depth + 1); return net.get(n) ?? "?"; };
  const name = (i: number, depth: number) => { const c = cells[i], n = CELLS[c.kind].i.length; c.name = `${c.kind}:${hash(c.nets.slice(0, n).map((x) => nameOf(x, depth)).join(","))}`; after(i).forEach((x, k) => net.set(x, k ? `${c.name}/${k}` : c.name)); };
  cells.forEach((c, i) => { if (!CELLS[c.kind].ff) name(i, 0); });
}
