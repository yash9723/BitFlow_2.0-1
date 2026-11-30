/**
 * lib/cdc.ts — a clock-domain-crossing (CDC) check, in the spirit of industrial CDC tools, run on the
 * flattened RTL netlist Yosys writes (RTL_SCRIPT in lib/synth/yosys.ts, in the browser). Every
 * flip-flop gets a clock domain; a flip-flop whose data or enable comes from a flip-flop on another
 * clock is a crossing, and each crossing is classed:
 *
 *   ok       a two-flip-flop synchroniser: the first flop takes the other domain's flop directly and
 *            feeds only a second flop on its own clock.
 *   error    unsynchronised (the crossing value is used straight away), or logic before the
 *            synchroniser (the crossing can glitch, and the glitch can be captured).
 *   warning  several bits through separate synchronisers (they can settle on different cycles), or an
 *            asynchronous reset released without a synchroniser in a design with two or more clocks.
 *
 * A `// cdc: <reason>` comment on the destination's line waives a crossing: it is still listed, with
 * the reason, but not counted. Pure, so scripts/cdc.check.ts tests it on real Yosys netlists.
 */
import { blank, driverOf, type SourceFile } from "@/lib/verilog-lang";

type Bit = number | string;
interface YCell { type: string; connections: Record<string, Bit[]>; attributes?: Record<string, string> }
interface YModule {
  attributes?: Record<string, unknown>;
  ports?: Record<string, { direction: string; bits: Bit[] }>;
  cells?: Record<string, YCell>;
  netnames?: Record<string, { bits: Bit[]; hide_name?: number }>;
}

export interface CdcIssue {
  severity: "error" | "warning" | "ok";
  kind: "unsynchronised" | "logic" | "bus" | "reset" | "synchronised";
  /** Where the crossing starts and ends (net names, hierarchical after flattening), and their clocks. */
  from: string; to: string; fromDomain: string; toDomain: string;
  bits: number;
  file: string | null; line: number | null;
  /** The reason in a `// cdc:` comment on the destination line, when the crossing is waived. */
  waived: string | null;
  message: string;
}
export interface CdcReport { domains: { name: string; flops: number }[]; issues: CdcIssue[] }

const FLOP = /^\$(dff|dffe|adff|adffe|sdff|sdffe|sdffce|dffsr|dffsre|aldff|aldffe)$/;
const OUTPUT_PORTS = new Set(["Y", "Q", "X", "CO", "DATA", "RD_DATA"]);
const PASS = /^\$(not|buf|pos)$/;   // a clock or reset through these is the same signal
const WAIVER = /\/\/\s*cdc\s*:\s*(.*)$/i;

/** First design-file location in a Yosys src attribute ("design.v:4.3-7.6|..."). */
function srcLoc(src: string | undefined): { file: string; line: number } | null {
  const m = /([^|:]+):(\d+)/.exec(src ?? "");
  return m ? { file: m[1], line: Number(m[2]) } : null;
}
const waiverIn = (text: string) => { const m = WAIVER.exec(text); return m ? m[1].trim() || "waived" : null; };

export function checkCdc(netlist: { modules?: Record<string, YModule> }, files: SourceFile[]): CdcReport {
  const mods = Object.values(netlist.modules ?? {});
  const mod = mods.find((m) => m.attributes?.top) ?? mods[0];
  if (!mod) return { domains: [], issues: [] };
  const cells = Object.entries(mod.cells ?? {});
  const topPorts = new Set(Object.keys(mod.ports ?? {}));

  // Who drives each bit, and who reads it.
  const driver = new Map<Bit, { cell: YCell; port: string }>();
  const readers = new Map<Bit, { cell: YCell; port: string }[]>();
  for (const [, cell] of cells) {
    for (const [port, bits] of Object.entries(cell.connections)) {
      for (const b of bits) {
        if (typeof b !== "number") continue;
        if (OUTPUT_PORTS.has(port)) driver.set(b, { cell, port });
        else readers.set(b, [...(readers.get(b) ?? []), { cell, port }]);
      }
    }
  }
  const outputBits = new Set(Object.values(mod.ports ?? {}).filter((p) => p.direction === "output").flatMap((p) => p.bits));

  // Readable names: the nets that carry a bit, preferring registers (assigned with <=) over ports.
  const names = new Map<Bit, string[]>();
  for (const [n, net] of Object.entries(mod.netnames ?? {})) {
    if (net.hide_name) continue;
    for (const b of net.bits) names.set(b, [...(names.get(b) ?? []), n]);
  }
  const lineCache = new Map<string, { file: string; line: number; text: string } | null>();
  const assignment = (net: string) => {
    if (!lineCache.has(net)) {
      const dot = net.lastIndexOf(".");
      const loc = driverOf(files, net.slice(dot + 1), dot < 0 ? "" : net.slice(0, dot));
      const file = loc ? files.find((f) => f.name === loc.file) : null;
      lineCache.set(net, loc && file ? { file: loc.file, line: loc.line, text: file.text.split("\n")[loc.line - 1] ?? "" } : null);
    }
    return lineCache.get(net)!;
  };
  const nameOf = (b: Bit): string => {
    const rank = (n: string) => (topPorts.has(n) ? 2 : 0) + (/<=/.test(blank(assignment(n)?.text ?? "")) ? 0 : 1);
    return [...(names.get(b) ?? [])].sort((x, y) => rank(x) - rank(y) || x.length - y.length)[0] ?? `bit ${b}`;
  };

  const root = (b: Bit): Bit => {
    for (let k = 0; k < 32; k++) {
      const d = driver.get(b);
      if (!d || !PASS.test(d.cell.type)) return b;
      b = d.cell.connections.A[0];
    }
    return b;
  };
  // A clock or reset is named as it enters the design: the top-level port, else the shortest name.
  const signalName = (b: Bit) => [...(names.get(b) ?? [])].sort((x, y) => Number(!topPorts.has(x)) - Number(!topPorts.has(y)) || x.length - y.length)[0] ?? `bit ${b}`;
  const flops = cells.filter(([, c]) => FLOP.test(c.type)).map(([, c]) => c);
  const domainOf = new Map<YCell, string>(flops.map((c) => [c, signalName(root(c.connections.CLK[0]))]));

  /** The flops a bit comes from, back through combinational logic; `direct` when it is a flop's output. */
  const sourcesOf = (start: Bit) => {
    const out = new Set<YCell>(), seen = new Set<Bit>(), stack = [start];
    let logic = false;
    while (stack.length) {
      const b = stack.pop()!;
      if (typeof b !== "number" || seen.has(b)) continue;
      seen.add(b);
      const d = driver.get(b);
      if (!d) continue;                                     // a module input, or undriven
      if (FLOP.test(d.cell.type)) { out.add(d.cell); continue; }
      logic = true;
      for (const [port, bits] of Object.entries(d.cell.connections)) if (!OUTPUT_PORTS.has(port)) stack.push(...bits);
    }
    return { flops: [...out], direct: !logic };
  };

  // Crossings, grouped by the destination net.
  interface Group { to: string; toDomain: string; from: Set<string>; fromDomain: Set<string>; bits: Set<Bit>; logic: boolean; unsynced: boolean; cell: YCell }
  const groups = new Map<string, Group>();
  for (const f of flops) {
    const dom = domainOf.get(f)!;
    const q = f.connections.Q ?? [];
    const inputs: [Bit, number][] = (f.connections.D ?? []).map((b, i) => [b, i]);
    for (const port of ["EN", "SRST"]) for (const b of f.connections[port] ?? []) inputs.push([b, -1]);
    for (const [b, i] of inputs) {
      const src = sourcesOf(b);
      const foreign = src.flops.filter((g) => domainOf.get(g) !== dom);
      if (!foreign.length) continue;
      const qb = i >= 0 ? q[i] : q[0];
      const next = readers.get(qb) ?? [];
      const synced = src.direct && i >= 0 && !outputBits.has(qb) && next.length === 1
        && FLOP.test(next[0].cell.type) && next[0].port === "D" && domainOf.get(next[0].cell) === dom;
      const to = nameOf(qb);
      const g = groups.get(to) ?? { to, toDomain: dom, from: new Set<string>(), fromDomain: new Set<string>(), bits: new Set<Bit>(), logic: false, unsynced: false, cell: f };
      for (const s of foreign) { g.from.add(nameOf(src.direct ? b : s.connections.Q[0])); g.fromDomain.add(domainOf.get(s)!); }
      g.bits.add(qb);
      g.logic ||= !src.direct;
      g.unsynced ||= src.direct && !synced;
      groups.set(to, g);
    }
  }

  const issues: CdcIssue[] = [];
  const where = (net: string, cell: YCell) => {
    const a = assignment(net);
    if (a) return a;
    const s = srcLoc(cell.attributes?.src);
    return { file: s?.file ?? null, line: s?.line ?? null, text: s ? files.find((f) => f.name === s.file)?.text.split("\n")[s.line - 1] ?? "" : "" };
  };
  for (const g of groups.values()) {
    const from = [...g.from].join(", "), fromDomain = [...g.fromDomain].join(", "), bits = g.bits.size;
    const at = where(g.to, g.cell);
    const base = { from, to: g.to, fromDomain, toDomain: g.toDomain, bits, file: at.file, line: at.line, waived: waiverIn(at.text) };
    if (g.logic) {
      issues.push({ ...base, severity: "error", kind: "logic",
        message: `${g.to} (${g.toDomain}) is fed by logic on ${from} from ${fromDomain}. Logic before a synchroniser can glitch, and ${g.toDomain} can capture the glitch. Register the value on ${fromDomain} first, then synchronise that register.` });
    } else if (g.unsynced) {
      issues.push({ ...base, severity: "error", kind: "unsynchronised",
        message: `${g.to} (${g.toDomain}) takes ${from} straight from ${fromDomain} and uses it at once. If ${from} changes close to a ${g.toDomain} edge, ${g.to} can go metastable. Pass it through two flip-flops on ${g.toDomain} first.` });
    } else if (bits > 1) {
      issues.push({ ...base, severity: "warning", kind: "bus",
        message: `${bits} bits of ${from} cross from ${fromDomain} into ${g.to} through separate synchronisers. Each bit can settle on a different ${g.toDomain} cycle, so ${g.to} can briefly hold a value ${from} never had. Use Gray code (one bit changes at a time), a handshake, or an async FIFO.` });
    } else {
      issues.push({ ...base, severity: "ok", kind: "synchronised",
        message: `${from} reaches ${g.toDomain} through two flip-flops (${g.to} and the next one): a correct synchroniser for a single bit.` });
    }
  }

  // Asynchronous resets released without a synchroniser, when there is more than one clock.
  const domains = [...new Set(domainOf.values())];
  if (domains.length > 1) {
    const seen = new Set<string>();
    for (const f of flops) {
      const arst = f.connections.ARST?.[0];
      if (arst === undefined) continue;
      const r = root(arst), d = driver.get(r), dom = domainOf.get(f)!;
      if (d && FLOP.test(d.cell.type) && domainOf.get(d.cell) === dom) continue;   // a reset synchroniser on this clock
      const reset = signalName(r), key = `${reset}|${dom}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const s = srcLoc(f.attributes?.src), text = s ? files.find((x) => x.name === s.file)?.text.split("\n")[s.line - 1] ?? "" : "";
      issues.push({ severity: "warning", kind: "reset", from: reset, to: `flops on ${dom}`, fromDomain: "asynchronous", toDomain: dom, bits: 1,
        file: s?.file ?? null, line: s?.line ?? null, waived: waiverIn(text),
        message: `The flops on ${dom} are reset by ${reset} directly. Its release can land close to a ${dom} edge, so they can leave reset on different cycles. Assert it asynchronously, but release it through two flip-flops on ${dom}.` });
    }
  }

  const order = { error: 0, warning: 1, ok: 2 };
  issues.sort((a, b) => Number(!!a.waived) - Number(!!b.waived) || order[a.severity] - order[b.severity] || (a.line ?? 0) - (b.line ?? 0));
  return { domains: domains.map((name) => ({ name, flops: flops.filter((c) => domainOf.get(c) === name).length })), issues };
}
