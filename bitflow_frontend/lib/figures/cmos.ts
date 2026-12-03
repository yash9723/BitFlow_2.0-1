/**
 * lib/figures/cmos.ts — the truth behind the Academy's CMOS figures (components/figures): an inverter and a 2-input
 * NAND driving a load, stepped in time with the same square-law transistors as the transistor lab (lib/analog/mos.ts).
 * The figures draw transistors as gate valves: how far a valve is open is its channel's conductance, the output
 * chamber's level is the output voltage, and the flow meter reads the current drawn from the supply.
 * Simulated time is slowed so a switch can be watched: one second on screen is SLOW_PS picoseconds.
 */
import { SKY130_TEACH, mosCurrent, type Tech } from "@/lib/analog/mos";

export const TECH: Tech = SKY130_TEACH;
export const L = 0.15;
/** Balanced sizes: the PMOS 2.5 times wider, so the inverter switches at half the supply (chapter 22). */
export const WN = 0.42, WP = 1.05;
/** A NAND's series NMOS are twice as wide, so its pull-down matches one PMOS. */
export const NAND_WN = 0.84;
export const LOAD_FF = 20;
/** The node between a NAND's two series NMOS. */
export const NODE_FF = 1.5;
/** One second on screen shows this many picoseconds. */
export const SLOW_PS = 100;
/** Full scale of the flow meter, A (just above a 1.05 µm PMOS's saturation current). */
export const METER_A = 0.6e-3;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** How far a valve is open, 0 to 1: the channel's overdrive as a share of the most it can have. */
export const nOpen = (vgs: number, t = TECH) => clamp01((vgs - t.vtn) / (t.vdd - t.vtn));
export const pOpen = (vsg: number, t = TECH) => clamp01((vsg - t.vtp) / (t.vdd - t.vtp));

export interface InvState { vout: number; idd: number; ignd: number }
/** Advance the inverter by `ps` picoseconds with input `vin`: C·dVout/dt = I(PMOS) − I(NMOS). */
export function stepInverter(s: InvState, vin: number, ps: number, t = TECH): InvState {
  const c = LOAD_FF * 1e-15, n = Math.max(1, Math.ceil(ps / 0.5)), dt = (ps * 1e-12) / n;
  let v = s.vout, ip = 0, inn = 0;
  for (let i = 0; i < n; i++) {
    ip = mosCurrent("p", WP, L, t.vdd, vin, v, t).i;     // VDD → out
    inn = mosCurrent("n", WN, L, v, vin, 0, t).i;        // out → ground
    v = Math.min(t.vdd, Math.max(0, v + ((ip - inn) / c) * dt));
  }
  return { vout: v, idd: Math.max(0, ip), ignd: Math.max(0, inn) };
}

/** The settled output for a held input (stepped until it stops moving). */
export function settleInverter(vin: number, t = TECH): InvState {
  let s: InvState = { vout: vin < t.vdd / 2 ? t.vdd : 0, idd: 0, ignd: 0 };
  for (let i = 0; i < 400; i++) s = stepInverter(s, vin, 5, t);
  return s;
}

export interface NandState { vout: number; vx: number; idd: number; ignd: number }
/** Advance a 2-input NAND: two PMOS in parallel from VDD to out, two NMOS in series out → x → ground. */
export function stepNand(s: NandState, a: number, b: number, ps: number, t = TECH): NandState {
  const cOut = LOAD_FF * 1e-15, cX = NODE_FF * 1e-15, n = Math.max(1, Math.ceil(ps / 0.25)), dt = (ps * 1e-12) / n;
  let v = s.vout, x = s.vx, ip = 0, i2 = 0;
  for (let i = 0; i < n; i++) {
    ip = mosCurrent("p", WP, L, t.vdd, a, v, t).i + mosCurrent("p", WP, L, t.vdd, b, v, t).i;
    const i1 = mosCurrent("n", NAND_WN, L, v, a, x, t).i;    // out → x (top NMOS, gate A)
    i2 = mosCurrent("n", NAND_WN, L, x, b, 0, t).i;          // x → ground (bottom NMOS, gate B)
    v = Math.min(t.vdd, Math.max(0, v + ((ip - i1) / cOut) * dt));
    x = Math.min(t.vdd, Math.max(0, x + ((i1 - i2) / cX) * dt));
  }
  return { vout: v, vx: x, idd: Math.max(0, ip), ignd: Math.max(0, i2) };
}

export function settleNand(a: number, b: number, t = TECH): NandState {
  let s: NandState = { vout: t.vdd, vx: 0, idd: 0, ignd: 0 };
  for (let i = 0; i < 800; i++) s = stepNand(s, a, b, 5, t);
  return s;
}
