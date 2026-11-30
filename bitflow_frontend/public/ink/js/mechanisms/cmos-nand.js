/* =========================================================================
   CMOS NAND gate (Academy: Logic Families, speed).
   Two PMOS in parallel from VDD to the output, two NMOS in series from the
   output to ground. One turn of the driver steps the inputs through 00, 01,
   11 and 10, a quarter turn each. The output is the voltage on the load: it
   charges or drains exponentially through whichever path conducts, with a
   time constant of the path's resistance times the load. The series NMOS
   path has twice one transistor's resistance, so the output falls about
   twice as slowly as an inverter's. Everything is a function of the angle:
   the load's voltage is the periodic steady state, worked out exactly.
   Resistances are in units of one NMOS; a PMOS is taken as twice that.
   ========================================================================= */
import { HUES, mod, clamp01 } from '../kit.js';

// ---------- the model ----------
export const VDD = 1.8;
export const R_N = 1, R_P = 2;                    // one NMOS, one PMOS (PMOS carry current less well)
export const K = 3;                               // degrees of turn per unit of resistance per gate of load
export const BOUNDS = [0, 90, 180, 270];          // inputs 00, 01, 11, 10
export const INPUTS = [[0, 0], [0, 1], [1, 1], [1, 0]];
export const fanout = (x) => 1 + Math.round(clamp01(x) * 7);
/** The inputs at an angle. */
export const inputsAt = (phi) => INPUTS[Math.min(3, Math.floor(mod(phi, 360) / 90))];
/** Which transistors conduct: a PMOS when its input is 0, an NMOS when its input is 1. */
export const conducting = (a, b) => ({ pA: !a, pB: !b, nA: !!a, nB: !!b });
/** The path to the output: up through the PMOS that conduct, or down through both NMOS in series. */
export function path(a, b) {
  const c = conducting(a, b), up = (c.pA ? 1 : 0) + (c.pB ? 1 : 0);
  if (c.nA && c.nB) return { to: 0, r: 2 * R_N };            // series: resistances add
  return { to: VDD, r: R_P / up };                            // parallel: one PMOS, or two side by side
}
/** The time constant, in degrees, for a path driving n gates. An inverter's NMOS alone would be R_N * K * n. */
export const tau = (r, n) => r * K * n;
/** The output voltage at an angle: the periodic steady state, each quarter relaxing towards its path's target. */
export function vout(phi, n) {
  const step = (v, seg, span) => { const p = path(...INPUTS[seg]); return p.to + (v - p.to) * Math.exp(-span / tau(p.r, n)); };
  let v = VDD;
  for (let cycle = 0; cycle < 6; cycle++) for (let seg = 0; seg < 4; seg++) v = step(v, seg, 90);
  const x = mod(phi, 360), seg = Math.min(3, Math.floor(x / 90));
  for (let k = 0; k < seg; k++) v = step(v, k, 90);
  return step(v, seg, x - seg * 90);
}

const X_PA = -0.45, X_PB = 0.45, Y_P = 0.8, Y_NA = -0.1, Y_NB = -0.75, Y_OUT = 0.35, X_CAP = 1.6;

export default {
  id: 'cmos-nand',
  meta: {
    pageTitle: 'How a CMOS NAND gate switches, and why it falls slowly',
    fig: 'Fig. 17',
    caption: 'CMOS NAND · two PMOS in parallel, two NMOS in series',
    title: 'How a CMOS NAND gate switches, and why its output falls slowly',
    lede: 'Any 0 on an input opens a way up to VDD. Only two 1s together open the way down, and that way runs through two transistors.',
    titleBlock: { title: '2-input CMOS NAND', dwg: 'BF-ACAD-17' },
    alt: 'Interactive 3D drawing of a CMOS NAND gate: two PMOS transistors side by side between VDD and the output, two NMOS stacked between the output and ground, and a load capacitor on the output',
    layout: 'figure',
  },
  cycle: 360,
  start: 45,
  phases: [
    { name: 'Both 0', nick: 'up', list: 'A0 B0', short: '00', key: 'Inputs 00', color: HUES.blue,
      text: 'A and B are both 0, so both PMOS conduct and both NMOS are off. The output is pulled up to VDD through two transistors side by side, the easiest path there is. Once the load is charged, no current flows.' },
    { name: 'B is 1', nick: 'hold', list: 'A0 B1', short: '01', key: 'Inputs 01', color: HUES.grey,
      text: "B rises to 1. Its NMOS turns on and its PMOS turns off, but the NMOS chain is still broken, because A's NMOS is off. PMOS A alone keeps the output at VDD: one 0 on any input is enough for a NAND to output 1." },
    { name: 'Both 1', nick: 'down', list: 'A1 B1', short: '11', key: 'Inputs 11', color: HUES.red,
      text: "Now both NMOS conduct and both PMOS are off, so the load drains to ground. The path runs through two transistors in series, twice the resistance of one, so the output falls about twice as slowly as an inverter's would. A heavier load makes it slower still." },
    { name: 'A is 1', nick: 'back', list: 'A1 B0', short: '10', key: 'Inputs 10', color: HUES.ochre,
      text: 'B falls back to 0. Its NMOS breaks the chain and its PMOS charges the load back to VDD. Only one PMOS conducts, and PMOS carry current less well than NMOS, so this rise is not quick either. Designers widen the transistors to even this out.' },
  ],
  bounds: () => BOUNDS,
  instances: { count: 1, label: 'Gate', short: 'Gate', offset: [0] },
  driver: {
    inputLabel: 'Load',
    inputHint: 'How many gate inputs the output drives. Each one is a little capacitor to charge and drain.',
    input: 0.15,
    target: () => 1,
    inputFormat: (x) => `${fanout(x)} gate${fanout(x) > 1 ? 's' : ''}`,
    inertia: 2,
    degPerSec: () => 360 / 6,
  },
  // A real NAND switches in tens of picoseconds; these only slow the drawing down.
  speeds: [4, 2, 1],
  speed: 2,
  speedNames: { 4: 'slow', 2: 'medium', 1: 'fast' },
  layers: [{ key: 'cases', label: 'Transistor cases', on: true }],
  view: { target: [0.4, 0, 0], dir: [0.35, 0.4, 1], radius: 2.4, radiusFigure: 1.9, radiusCompact: 2.0, minDist: 5, maxDist: 28,
    box: [[-1.0, -1.35, -0.5], [1.9, 1.35, 0.5]] },
  compactCallouts: [1, 4, 8],

  build(kit) {
    const { THREE, part, ghost, M, toon, scene, flash } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const at = (obj, x, y, z = 0) => { obj.position.set(x, y, z); root.add(obj); return obj; };
    const wire = (x, y0, y1) => at(part(box(0.06, Math.abs(y1 - y0), 0.06), M.steel), x, (y0 + y1) / 2);

    // rails and the output node
    at(part(box(2.2, 0.08, 0.08), M.dark), 0.3, 1.25);                    // VDD
    at(part(box(2.2, 0.08, 0.08), M.dark), 0.3, -1.25);                   // ground
    at(part(box(2.15, 0.07, 0.07), M.steel), 0.58, Y_OUT);                // the output node

    // a transistor: body, a channel bar on its face (copper while it conducts), a gate plate on its side (copper for input 1)
    const cases = [];
    function fet(x, y) {
      at(part(box(0.5, 0.42, 0.42), M.alloy), x, y);
      const ch = toon('#ffffff'); ch.color.set(M.steel.color);
      at(part(box(0.1, 0.44, 0.06), ch), x, y, 0.24);
      const gm = toon('#ffffff'); gm.color.set(M.rubber.color);
      at(part(box(0.06, 0.3, 0.3), gm), x - 0.31, y);
      cases.push(at(ghost(box(0.62, 0.54, 0.54)), x, y));
      return { ch, gm };
    }
    const pA = fet(X_PA, Y_P), pB = fet(X_PB, Y_P), nA = fet(0, Y_NA), nB = fet(0, Y_NB);
    // wiring: PMOS between VDD and the node, NMOS stacked from the node to ground
    [X_PA, X_PB].forEach((x) => { wire(x, 1.01, 1.25); wire(x, Y_OUT, 0.59); });
    wire(0, Y_NA + 0.21, Y_OUT); wire(0, Y_NB + 0.21, Y_NA - 0.21); wire(0, -1.25, Y_NB - 0.21);

    // the load: a glass capacitor whose copper fill is the output voltage
    wire(X_CAP, 0.05, Y_OUT);
    at(part(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 32), M.glass), X_CAP, -0.3);
    const fill = at(part(new THREE.CylinderGeometry(0.2, 0.2, 1, 32), M.copper), X_CAP, -0.3);
    wire(X_CAP, -1.25, -0.65);
    const flashes = [Y_NA, Y_NB].map((y) => { const f = flash(0.001); f.position.set(0.3, y, 0.3); root.add(f); return f; });

    function pose(theta, _dt, s) {
      const phi = mod(theta, 360), [a, b] = inputsAt(phi), c = conducting(a, b), n = fanout(s.input);
      const on = (m, yes) => m.color.set(yes ? M.copper.color : M.steel.color);
      on(pA.ch, c.pA); on(pB.ch, c.pB); on(nA.ch, c.nA); on(nB.ch, c.nB);
      pA.gm.color.set(a ? M.copper.color : M.rubber.color); nA.gm.color.set(a ? M.copper.color : M.rubber.color);
      pB.gm.color.set(b ? M.copper.color : M.rubber.color); nB.gm.color.set(b ? M.copper.color : M.rubber.color);
      const v = vout(phi, n), h = Math.max(0.001, 0.66 * v / VDD);
      fill.scale.y = h; fill.position.y = -0.63 + h / 2;
      // current through the series pair: brightest as the drain starts, fading as the load empties
      const flowing = c.nA && c.nB ? 0.35 * (v / VDD) + 0.001 : 0.001;
      flashes.forEach((f) => f.scale.setScalar(flowing));
    }
    const pathText = (phi) => { const [a, b] = inputsAt(phi); return a && b ? 'down through both NMOS' : !a && !b ? 'up through both PMOS' : `up through PMOS ${a ? 'B' : 'A'}`; };
    return {
      root,
      pose,
      setLayer(key, on) { if (key === 'cases') cases.forEach((g) => { g.visible = on; }); },
      callouts: [
        { n: 1, name: 'VDD', at: (v) => v.set(-0.7, 1.25, 0.05) },
        { n: 2, name: 'PMOS A', at: (v) => v.set(X_PA, Y_P, 0.27) },
        { n: 3, name: 'PMOS B, beside it', at: (v) => v.set(X_PB, Y_P, 0.27) },
        { n: 4, name: 'Output', at: (v) => v.set(1.0, Y_OUT, 0.05) },
        { n: 5, name: 'NMOS A', at: (v) => v.set(0, Y_NA, 0.27) },
        { n: 6, name: 'NMOS B, in series below', at: (v) => v.set(0, Y_NB, 0.27) },
        { n: 7, name: 'Ground', at: (v) => v.set(-0.7, -1.25, 0.05) },
        { n: 8, name: 'Load', at: (v) => v.set(X_CAP, -0.3, 0.25) },
      ],
      readouts: [
        { label: 'A B', value: ({ phi }) => inputsAt(phi).join(' ') },
        { label: 'Output', value: ({ phi, s }) => `${vout(phi, fanout(s.input)).toFixed(2)} V` },
        { label: 'Path', value: ({ phi }) => { const t = pathText(phi); return t.startsWith('down') ? { text: t, cls: 'hot' } : t; } },
        { label: 'Load', value: ({ s }) => `${fanout(s.input)} gate${fanout(s.input) > 1 ? 's' : ''}` },
      ],
    };
  },
};
