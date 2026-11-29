/* =========================================================================
   CMOS inverter, switching (Academy: Logic Gates, "What's inside a gate").
   One PMOS above, one NMOS below, a load capacitance on the output. The driver
   angle sweeps the input from 0 V to VDD and back; every phase boundary is the
   input crossing a transistor threshold, so they follow from the voltages below.
   Numbers are a simplified 1.8 V process, rounded; the switch logic is the real one.
   ========================================================================= */
import { HUES, D2R, mod, clamp01, BLUEPRINT } from '../kit.js';

// ---------- the electrical model: everything from the angle and the load ----------
export const VDD = 1.8, VTN = 0.45, VTP = 0.45;   // supply, NMOS threshold, |PMOS threshold|
const acosDeg = (x) => Math.acos(x) / D2R;
const TH_S = acosDeg(1 - (2 * VTN) / VDD);           // where Vin crosses VTN (60°)
const TH_P = acosDeg(1 - (2 * (VDD - VTP)) / VDD);   // where Vin crosses VDD - |VTP| (120°)
/** Input voltage: a smooth sweep, phi = 0 where it falls through the NMOS threshold. */
export const vin = (phi) => (VDD * (1 - Math.cos((phi - TH_S) * D2R))) / 2;
/** Phase starts: output high, switching down, output low, switching up. */
export const BOUNDS = [0, 2 * TH_S, TH_S + TH_P, 360 - TH_P + TH_S];
/** How hard each transistor conducts (0 off, 1 fully on), square-law above threshold. */
export const gn = (v) => clamp01((v - VTN) / (VDD - VTN)) ** 2;
export const gp = (v) => clamp01((VDD - v - VTP) / (VDD - VTP)) ** 2;
/** Fan-out (gates driven) from the slider. */
export const fanout = (x) => 1 + Math.round(clamp01(x) * 7);

/**
 * Output voltage over one cycle, in its periodic steady state, for a load of `n` gate inputs:
 * C dVout = (gp (VDD - Vout) - gn Vout) dθ. A bigger load is a bigger C, so Vout lags the input.
 * Returns a 1° table, so Vout is a pure function of the angle (scrubbing and stepping stay exact).
 */
const tables = new Map();
export function voutTable(n) {
  if (tables.has(n)) return tables.get(n);
  const K = 0.12, SUB = 8, out = new Float64Array(361);
  let v = VDD, iPeak = 1e-9;
  for (let lap = 0; lap < 4; lap++) {
    for (let d = 0; d < 360; d++) {
      if (lap === 3) out[d] = v;
      for (let k = 0; k < SUB; k++) {
        const phi = d + k / SUB, x = vin(phi);
        const ip = gp(x) * (VDD - v), inn = gn(x) * v;
        if (lap === 3) iPeak = Math.max(iPeak, ip, inn);
        v += ((K / n) * (ip - inn)) / SUB;
      }
    }
  }
  out[360] = out[0];
  const t = { out, iPeak };
  tables.set(n, t);
  return t;
}
export function vout(phi, n) {
  const { out } = voutTable(n), p = mod(phi, 360), i = Math.floor(p), f = p - i;
  return out[i] * (1 - f) + out[i + 1] * f;
}
/** Currents at an instant: from VDD (through the PMOS), into ground (through the NMOS), and straight through. */
export function currents(phi, n) {
  const x = vin(phi), v = vout(phi, n), { iPeak } = voutTable(n);
  const ip = gp(x) * (VDD - v), inn = gn(x) * v, through = Math.min(ip, inn);
  return { ip: ip / iPeak, in: inn / iPeak, through: through / iPeak, charge: (ip - through) / iPeak, drain: (inn - through) / iPeak };
}

export default {
  id: 'cmos-inverter',
  meta: {
    pageTitle: 'How a CMOS inverter switches',
    fig: 'Fig. 05',
    caption: 'CMOS inverter · one switching cycle',
    title: 'How a CMOS inverter flips its output',
    lede: 'Two transistors that never both stay on: one pulls the output up, the other pulls it down.',
    titleBlock: { title: 'CMOS inverter', dwg: 'BF-ACAD-05' },
    alt: 'Interactive 3D drawing of a CMOS inverter: a PMOS transistor above an NMOS transistor, the input on the left and a load on the output',
    layout: 'figure',
  },
  cycle: 360,
  start: 60,
  phases: [
    { name: 'Output high', nick: 'high', list: 'High', short: 'HIGH', key: 'Output high', color: HUES.red,
      text: 'The input is near 0 V, so the PMOS at the top conducts and the NMOS at the bottom is off. The output is joined to VDD and the load stays charged. No current flows, because the path to ground is open.' },
    { name: 'Switching down', nick: 'fall', list: 'Fall', short: 'FALL', key: 'Switching down', color: HUES.ochre,
      text: 'The input rises past the NMOS threshold. For a moment both transistors conduct and current runs straight from VDD to ground. As the input keeps climbing the NMOS wins and drains the load.' },
    { name: 'Output low', nick: 'low', list: 'Low', short: 'LOW', key: 'Output low', color: HUES.blue,
      text: 'The input is near VDD, so the NMOS conducts and the PMOS is off. The output sits at 0 V. Again no current flows, since one of the two switches is always open.' },
    { name: 'Switching up', nick: 'rise', list: 'Rise', short: 'RISE', key: 'Switching up', color: HUES.grey,
      text: 'The input falls back past the PMOS threshold. Both conduct for a moment, then the PMOS takes over and charges the load from VDD. A bigger load takes longer to charge, so the output lags behind.' },
  ],
  bounds: () => BOUNDS,
  instances: { count: 1, label: 'Inverter', short: 'Inverter', offset: [0] },
  driver: {
    inputLabel: 'Load',
    inputHint: 'How many gate inputs the output drives. Each one is a little capacitor to charge.',
    input: 0.15,
    target: () => 1,
    inputFormat: (x) => `${fanout(x)} gate${fanout(x) > 1 ? 's' : ''}`,
    inertia: 2,
    degPerSec: () => 360 / 5,                 // one input cycle in 5 s at the fastest setting
  },
  // A real inverter switches in tens of picoseconds; these only slow the drawing down.
  speeds: [4, 2, 1],
  speed: 2,
  speedNames: { 4: 'slow', 2: 'medium', 1: 'fast' },
  layers: [{ key: 'well', label: 'Wells', on: true }],
  view: { target: [0.15, 0, 0], dir: [0.42, 0.34, 1], radius: 2.2, radiusFigure: 2.15, radiusCompact: 2.25, minDist: 4, maxDist: 24,
    box: [[-2.25, -1.6, -0.45], [2.55, 1.6, 0.45]] },
  compactCallouts: [1, 3, 4, 7, 9],

  build(kit) {
    const { THREE, part, ghost, M, toon, stream, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const at = (obj, x, y, z = 0) => { obj.position.set(x, y, z); root.add(obj); return obj; };

    // rails
    at(part(box(1.7, 0.14, 0.5), M.steel), 0, 1.5);                    // VDD
    at(part(box(3.1, 0.14, 0.5), M.steel), 1.0, -1.5);                 // ground, out under the load

    // a transistor: source and drain blocks, the channel between them, oxide and gate in front
    const OFF = new THREE.Color(BLUEPRINT ? '#24395a' : '#e6eaf0');
    const ON = new THREE.Color(M.copper.color);
    function transistor(yc, flip) {
      const g = new THREE.Group();
      g.add(part(box(0.62, 0.34, 0.5), M.dark).translateY(flip * 0.44));       // source
      g.add(part(box(0.62, 0.34, 0.5), M.dark).translateY(-flip * 0.44));      // drain
      const chMat = toon('#ffffff');
      chMat.color.copy(OFF);
      g.add(part(box(0.62, 0.54, 0.44), chMat));                               // channel: its side shows past the gate
      g.add(part(box(0.5, 0.62, 0.03), M.ceramic, { outline: false }).translateZ(0.215));   // gate oxide
      g.add(part(box(0.56, 0.66, 0.08), M.copper).translateZ(0.28));          // gate
      g.position.y = yc;
      root.add(g);
      return { g, chMat };
    }
    const P = transistor(0.82, 1), N = transistor(-0.82, -1);
    const well = at(ghost(box(1.15, 1.45, 0.85)), 0, 0.82);              // the PMOS sits in an n-well
    const sub = at(ghost(box(1.15, 1.45, 0.85)), 0, -0.82);              // the NMOS in the p-substrate

    // output node, output wire, load capacitance
    at(part(box(0.14, 0.42, 0.14), M.steel), 0, 0);
    at(part(box(2.1, 0.1, 0.1), M.steel), 1.05, 0);
    at(part(box(0.1, 0.14, 0.1), M.steel), 2.1, -0.07);
    at(part(box(0.72, 0.06, 0.5), M.steel), 2.1, -0.15);                 // top plate
    at(part(box(0.72, 0.06, 0.5), M.steel), 2.1, -1.15);                 // bottom plate
    at(part(box(0.1, 0.26, 0.1), M.steel), 2.1, -1.31);
    const chargeMat = toon('#ffffff', { transparent: true, opacity: 0.55, depthWrite: false });
    const charge = at(new THREE.Mesh(box(0.52, 1, 0.36), chargeMat), 2.1, -0.65);

    // input: a level gauge, a wire, the bus to both gates
    at(part(new THREE.CylinderGeometry(0.17, 0.17, 1.9, 28, 1, true), M.glass, { edges: 0, outline: false }), -2.0, 0);
    at(kit.inkRing(0.17, 0.95), -2.0, 0); at(kit.inkRing(0.17, -0.95), -2.0, 0);
    const vinMat = toon('#ffffff', { transparent: true, opacity: 0.6, depthWrite: false });
    const vinCol = at(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 24), vinMat), -2.0, 0);
    at(part(box(0.95, 0.08, 0.08), M.steel), -1.38, 0, 0.28);
    at(part(box(0.08, 1.72, 0.08), M.steel), -0.9, 0, 0.28);
    at(part(box(0.62, 0.08, 0.08), M.steel), -0.59, 0.82, 0.28);
    at(part(box(0.62, 0.08, 0.08), M.steel), -0.59, -0.82, 0.28);

    // current: charging the load, draining it, and straight through (both on)
    const V = (x, y, z = 0.12) => new THREE.Vector3(x, y, z);
    const sCharge = stream([V(0, 1.5), V(0, 1.26), V(0, 0.82), V(0, 0.38), V(0, 0), V(1.0, 0), V(2.1, 0), V(2.1, -0.13)], HUES.red, { count: 26, parent: root });
    const sDrain = stream([V(2.1, -0.13), V(2.1, 0), V(1.0, 0), V(0, 0), V(0, -0.38), V(0, -0.82), V(0, -1.26), V(0, -1.5)], HUES.blue, { count: 26, parent: root });
    const sThrough = stream([V(0, 1.5, -0.12), V(0, 0.82, -0.12), V(0, 0, -0.12), V(0, -0.82, -0.12), V(0, -1.5, -0.12)], HUES.ochre, { count: 18, parent: root });

    const phaseColor = (phi) => { let k = 0; BOUNDS.forEach((b, j) => { if (phi >= b) k = j; }); return [HUES.red, HUES.ochre, HUES.blue, HUES.grey][k]; };
    let last = null;
    function pose(theta, _dt, s) {
      const phi = mod(theta, 360), n = fanout(s.input), x = vin(phi), v = vout(phi, n), c = currents(phi, n);
      P.chMat.color.copy(OFF).lerp(ON, gp(x));
      N.chMat.color.copy(OFF).lerp(ON, gn(x));
      const col = phaseColor(phi);
      chargeMat.color.set(col);
      vinMat.color.set(col);
      const h = Math.max(0.02, v / VDD) * 0.94;
      charge.scale.y = h; charge.position.y = -1.12 + h / 2;
      const hv = Math.max(0.02, x / VDD) * 1.86;
      vinCol.scale.y = hv; vinCol.position.y = -0.93 + hv / 2;
      // dots move as far as the angle moved, at the speed of their current; a jump doesn't count
      let d = last == null ? 0 : theta - last;
      if (Math.abs(d) > 180) d = 0;
      last = theta;
      for (const [st, i] of [[sCharge, c.charge], [sDrain, c.drain], [sThrough, c.through]]) {
        st.mat.opacity = clamp01(i * 4);
        st.advance(Math.abs(d) * 0.01 * clamp01(0.3 + i));
      }
    }
    return {
      root,
      pose,
      setLayer(key, on) { if (key === 'well') { well.visible = on; sub.visible = on; } },
      callouts: [
        { n: 1, name: 'VDD (supply)', at: (v) => v.set(-0.7, 1.55, 0.2) },
        { n: 2, name: 'PMOS gate', at: (v) => v.set(0.2, 1.05, 0.33) },
        { n: 3, name: 'PMOS channel', at: (v) => v.set(0.31, 0.82, -0.05) },
        { n: 4, name: 'Input', at: (v) => v.set(-2.0, 0.6, 0.15) },
        { n: 5, name: 'N-well', at: (v) => v.set(-0.55, 1.3, 0.4) },
        { n: 6, name: 'Output', at: (v) => v.set(1.1, 0.05, 0.05) },
        { n: 7, name: 'NMOS channel', at: (v) => v.set(0.31, -0.82, -0.05) },
        { n: 8, name: 'NMOS gate', at: (v) => v.set(0.2, -1.05, 0.33) },
        { n: 9, name: 'Load (next gates)', at: (v) => v.set(2.45, -0.6, 0.2) },
        { n: 10, name: 'Ground', at: (v) => v.set(1.6, -1.55, 0.2) },
      ],
      readouts: [
        { label: 'Input', value: ({ phi }) => `${vin(phi).toFixed(2)} V` },
        { label: 'Output', value: ({ phi, s }) => `${vout(phi, fanout(s.input)).toFixed(2)} V` },
        { label: 'Conducting', value: ({ phi }) => { const x = vin(phi), p = gp(x) > 0, nn = gn(x) > 0; return p && nn ? { text: 'both', cls: 'hot' } : p ? 'PMOS' : 'NMOS'; } },
        { label: 'Current from VDD', value: ({ phi, s }) => { const c = currents(phi, fanout(s.input)); const pct = Math.round(c.ip * 100); return c.through > 0.05 ? { text: `${pct}% of peak`, cls: 'hot' } : `${pct}% of peak`; } },
      ],
    };
  },
};
