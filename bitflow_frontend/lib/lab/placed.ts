/**
 * lib/lab/placed.ts — the inside of the chip: a design placed on an iCE40 by nextpnr, turned back into a netlist the lab's
 * engine can run, with where every logic cell really is. What lights up in the chip view is this circuit, not a drawing.
 *
 * An iCE40 logic cell is a 4-input table, a carry gate and a flip-flop. A table becomes multiplexers, the rest one gate each.
 * Pure. Self-check: scripts/lab-placed.check.ts (every lesson, against the design before placement).
 */
import type { Bit, BoardNetlist } from "../gate-sim";

/** One logic cell in use: the tile it's in, which of the tile's eight, and the nets on its pins (`out` is the carry, of a cell that only does that). */
export interface ChipCell { name: string; x: number; y: number; z: number; table: number; ff: boolean; carry: boolean; inputs: (Bit | null)[]; out: Bit | null; by: "table" | "carry" }
export interface PlacedDesign {
  net: BoardNetlist;
  cells: ChipCell[];
  /** The one name every joined wire goes by in `net`. */
  wire: (b: Bit) => Bit;
  /** Kinds of cell this can't run (memories, PLLs…): then the picture is right but the circuit isn't complete. */
  unknown: string[];
}
type Ports = Record<string, { direction: string; width: number }>;

const BEL = /X(\d+)\/Y(\d+)\/lc(\d)/;
const num = (v: unknown) => (typeof v === "string" ? parseInt(v, 2) : Number(v ?? 0));

/** `json`: what nextpnr --write gives. `ports`: the top module's, from before placement. */
export function placedDesign(json: any, ports: Ports): PlacedDesign {
  const mods = Object.values<any>(json?.modules ?? {}), mod = mods.find((m) => m.attributes?.top) ?? mods[0];
  if (!mod) throw new Error("nextpnr placed nothing.");
  const all = Object.entries<any>(mod.cells);
  let next = 2;
  for (const [, c] of all) for (const bits of Object.values<any>(c.connections)) for (const b of bits) if (typeof b === "number" && b >= next) next = b + 1;

  const net: BoardNetlist = { ports: Object.fromEntries(Object.entries(ports).map(([n, p]) => [n, { direction: p.direction, bits: Array(p.width).fill("0") }])), cells: [] };
  const cells: ChipCell[] = [], unknown = new Set<string>();
  const put = (type: string, conn: Record<string, Bit>) => { net.cells.push({ type, conn: Object.fromEntries(Object.entries(conn).map(([k, b]) => [k, [b]])) }); };
  const gate = (type: string, conn: Record<string, Bit>): Bit => { const Y = next++; put(type, { ...conn, Y }); return Y; };
  // Two names for one wire (a pad and what it feeds, a clock and its chip-wide copy) become one, not a gate between them:
  // the engine only runs fast when every flip-flop hangs on the clock itself.
  const same = new Map<Bit, Bit>();
  const join = (from: Bit, to: Bit) => { same.set(to, from); };
  const wire = (b: Bit): Bit => { let at = b; while (same.has(at)) at = same.get(at)!; return at; };
  // Constants are folded and equal multiplexers shared, so a table that ignores an input doesn't come to depend on it: with
  // that input wired back from its own output, it would look like a loop.
  const shared = new Map<string, Bit>();
  const mux = (a: Bit, b: Bit, s: Bit): Bit => {
    if (a === b || s === "0") return a;
    if (s === "1") return b;
    if (a === "0" && b === "1") return s;
    const key = `${a},${b},${s}`, had = shared.get(key);
    if (had !== undefined) return had;
    const y = gate("$_MUX_", { A: a, B: b, S: s });
    shared.set(key, y);
    return y;
  };

  // The carry wire is fixed in the chip: a cell's carry-in is the carry-out of the cell below it (lc0's comes from lc7 of the
  // tile below). nextpnr leaves it out of the file where a chain only passes through.
  const place = (c: any) => { const m = BEL.exec(c.attributes?.NEXTPNR_BEL ?? ""); return m ? { x: +m[1], y: +m[2], z: +m[3] } : null; };
  const level = (p: { x: number; y: number; z: number }) => `${p.x},${p.y * 8 + p.z}`;
  const carryOut = new Map<string, Bit>();
  for (const [, c] of all) { const p = place(c), o = c.connections.COUT?.[0]; if (p && o !== undefined) carryOut.set(level(p), o); }

  for (const [name, c] of all) {
    const p = c.parameters ?? {}, pin = (k: string): Bit | null => c.connections[k]?.[0] ?? null;
    if (c.type === "ICESTORM_LC") {
      const at = place(c), inputs = ["I0", "I1", "I2", "I3"].map(pin), table = num(p.LUT_INIT), ff = !!num(p.DFF_ENABLE), carry = !!num(p.CARRY_ENABLE);
      const o = pin("O"), lo = pin("LO"), co = pin("COUT"), below = at ? carryOut.get(level({ ...at, z: at.z - 1 })) : undefined;
      const cin: Bit = num(p.CIN_CONST) ? (num(p.CIN_SET) ? "1" : "0") : pin("CIN") ?? below ?? "0";
      let row: Bit[] = Array.from({ length: 16 }, (_, k) => String((table >> k) & 1));
      for (const i of inputs) row = Array.from({ length: row.length / 2 }, (_, k) => mux(row[2 * k], row[2 * k + 1], i ?? "0"));
      const f = row[0];
      if (carry && co !== null) {
        const a = inputs[1] ?? "0", b = inputs[2] ?? "0", either = gate("$_OR_", { A: a, B: b });
        join(gate("$_OR_", { A: gate("$_AND_", { A: a, B: b }), B: gate("$_AND_", { A: either, B: cin }) }), co);
      }
      if (lo !== null) join(f, lo);
      if (o !== null && !ff) join(f, o);
      if (o !== null && ff) {
        const sr = pin("SR"), cen = pin("CEN"), sync = !num(p.ASYNC_SR), value = num(p.SET_NORESET) ? "1" : "0", edge = num(p.NEG_CLK) ? "N" : "P";
        let d = sr !== null && sync ? mux(f, value, sr) : f;      // iCE40: a synchronous set or reset only acts while enabled
        if (cen !== null) d = mux(o, d, cen);
        if (sr !== null && !sync) put(`$_DFF_${edge}P${value}_`, { D: d, C: pin("CLK") ?? "0", Q: o, R: sr });
        else put(`$_DFF_${edge}_`, { D: d, C: pin("CLK") ?? "0", Q: o });
      }
      if (at) cells.push({ name, ...at, table, ff, carry, inputs, out: o ?? lo ?? co, by: o === null && lo === null ? "carry" : "table" });
    } else if (c.type === "SB_GB") {                              // a clock or reset put on one of the chip-wide wires
      const from = pin("USER_SIGNAL_TO_GLOBAL_BUFFER"), to = pin("GLOBAL_BUFFER_OUTPUT");
      if (from !== null && to !== null) join(from, to);
    } else if (c.type === "SB_IO" || c.type === "SB_GB_IO") {
      const m = /^(.*?)(?:\[(\d+)\])?\$sb_io$/.exec(name), port = m && net.ports[m[1]], k = Number(m?.[2] ?? 0);
      if (!port) { unknown.add(c.type); continue; }
      if (port.direction !== "input") { port.bits[k] = pin("D_OUT_0") ?? "0"; continue; }
      const pad = next++; port.bits[k] = pad;
      for (const to of [pin("D_IN_0"), pin("GLOBAL_BUFFER_OUTPUT")]) if (to !== null) join(pad, to);
    } else if (!name.startsWith("$PACKER_")) unknown.add(c.type);
  }
  for (const p of Object.values(net.ports)) p.bits = p.bits.map(wire);
  for (const c of net.cells) for (const k of Object.keys(c.conn)) c.conn[k] = c.conn[k].map(wire);
  for (const c of cells) { c.inputs = c.inputs.map((b) => (b === null ? null : wire(b))); c.out = c.out === null ? null : wire(c.out); }
  return { net, cells, wire, unknown: [...unknown] };
}
