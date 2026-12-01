/**
 * lib/analog/mos.ts — the MOSFET the transistor lab and the Academy simulate: the long-channel square law with
 * channel-length modulation, plus the capacitances that make a transistor slow down what drives it (gate) and what it
 * drives (drain). A teaching model: real 130 nm transistors are velocity-saturated and leak, so absolute currents and
 * delays are optimistic, but every trend (sizing, stacking, load, supply) comes out the right way and with the textbook
 * formulas, which is what the lessons and challenges check.
 */

export interface Tech {
  name: string;
  vdd: number;        // V
  vtn: number;        // V, NMOS threshold
  vtp: number;        // V, |PMOS threshold|
  kn: number;         // A/V², µn·Cox
  kp: number;         // A/V², µp·Cox
  lambda: number;     // 1/V, channel-length modulation
  cox: number;        // fF/µm², gate capacitance per area
  cj: number;         // fF/µm, drain/source capacitance per µm of width
  lmin: number;       // µm, the shortest channel
  wmin: number;       // µm, the narrowest
}

/** sky130-like numbers (1.8 V, 0.45 V thresholds, electrons about 2.5× as mobile as holes). */
export const SKY130_TEACH: Tech = {
  name: "sky130-like", vdd: 1.8, vtn: 0.45, vtp: 0.45, kn: 200e-6, kp: 80e-6, lambda: 0.1, cox: 8.5, cj: 1.0, lmin: 0.15, wmin: 0.42,
};

/** The 5 V, 1 V-threshold CMOS of the logic-families chapter, with matched transistors. */
export const CMOS_5V: Tech = { ...SKY130_TEACH, name: "5 V CMOS", vdd: 5, vtn: 1, vtp: 1, kn: 100e-6, kp: 100e-6, lambda: 0.02 };

export type MosType = "n" | "p";
export type Region = "off" | "linear" | "saturation";

/**
 * Drain current of one transistor, with the drain and source chosen by the voltages (a MOSFET is symmetric).
 * Returns the current flowing from terminal `a` to terminal `b` (negative if it flows the other way) and the region.
 */
export function mosCurrent(type: MosType, w: number, l: number, va: number, vg: number, vb: number, t: Tech): { i: number; region: Region } {
  // NMOS: source is the lower terminal; PMOS: the higher. Work in "overdrive" terms so both share one formula.
  const n = type === "n";
  const swap = n ? va < vb : va > vb;
  const vd = swap ? vb : va, vs = swap ? va : vb;
  const vov = n ? vg - vs - t.vtn : vs - vg - t.vtp;
  const vds = n ? vd - vs : vs - vd;   // ≥ 0
  const beta = (n ? t.kn : t.kp) * (w / l);
  let id = 0, region: Region = "off";
  if (vov > 0) {
    if (vds < vov) { id = beta * (vov * vds - (vds * vds) / 2) * (1 + t.lambda * vds); region = "linear"; }
    else { id = (beta / 2) * vov * vov * (1 + t.lambda * vds); region = "saturation"; }
  }
  // id flows drain → source for NMOS, source → drain for PMOS; express it as a → b
  const aToB = n ? (swap ? -id : id) : (swap ? id : -id);
  return { i: aToB, region };
}

/** Gate capacitance (fF) of a W×L transistor. */
export const gateCap = (w: number, l: number, t: Tech) => t.cox * w * l;
/** Drain (or source) junction capacitance (fF) of a W-wide transistor. */
export const drainCap = (w: number, t: Tech) => t.cj * w;
