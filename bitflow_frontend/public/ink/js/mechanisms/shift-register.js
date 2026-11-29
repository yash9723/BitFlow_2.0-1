/* =========================================================================
   4-bit shift register, serial in (Academy: Registers and Shift Registers).
   Four D flip-flops share one clock; each Q feeds the next D. One turn of the
   driver is one clock period. On every rising edge all four sample their D at
   once, so a bit moves exactly one place per clock. The register's contents are
   worked out from how many edges the angle has passed, so stepping and scrubbing
   back run the shift backwards too.
   ========================================================================= */
import { HUES, mod, clamp01, smooth } from '../kit.js';

// ---------- the model ----------
export const EDGE = 120;                          // the clock rises here...
export const FALL = 300;                          // ...and falls here
export const BOUNDS = [0, EDGE, 150, 240];       // setup, edge, clock-to-Q, wait
export const PATTERNS = ['10110010', '11110000', '10101010', '10000000'];
/** The serial input pattern chosen with the slider. */
export const patternOf = (x) => PATTERNS[Math.min(PATTERNS.length - 1, Math.floor(clamp01(x) * PATTERNS.length))];
/** Rising edges passed at an angle (the drawing starts with an empty register at theta = 0). */
export const edges = (theta) => Math.max(0, Math.floor((theta - EDGE) / 360) + 1);
/** The bit fed in on edge number k (1-based): the pattern, repeating. */
export const serialBit = (pattern, k) => +pattern[(k - 1) % pattern.length];
/** Q of each flip-flop (Q1 first) after n edges: Q1 holds the newest input bit. */
export function contents(pattern, n) {
  return [0, 1, 2, 3].map((i) => (n - i >= 1 ? serialBit(pattern, n - i) : 0));
}
/** Q1..Q4 as shown at an angle: the outputs only change a clock-to-Q delay after the edge. */
export const shown = (pattern, theta) => {
  const phi = mod(theta, 360), n = edges(theta);
  return contents(pattern, phi >= 150 || phi < EDGE ? n : n - 1);
};

const X = [-1.8, -0.6, 0.6, 1.8];                 // flip-flop centres
const X_IN = -2.95, X_OUT = 2.95;

export default {
  id: 'shift-register',
  meta: {
    pageTitle: 'How a shift register moves bits',
    fig: 'Fig. 14',
    caption: 'Shift register · four D flip-flops on one clock',
    title: 'How a shift register moves a bit one place per clock',
    lede: 'Four flip-flops, each feeding the next, all listening to the same clock edge.',
    titleBlock: { title: 'SIPO shift register', dwg: 'BF-ACAD-14' },
    alt: 'Interactive 3D drawing of a 4-bit shift register: four D flip-flops in a row on a shared clock line, with bits moving from left to right',
    layout: 'figure',
  },
  cycle: 360,
  start: 40,
  phases: [
    { name: 'Setup', nick: 'ready', list: 'Setup', short: 'SETUP', key: 'Setup', color: HUES.grey,
      text: 'The clock is low. Each flip-flop\'s D input already shows the bit to its left, and the next serial bit waits at the input. The D values must stay steady for a short setup time before the edge.' },
    { name: 'Rising edge', nick: 'tick', list: 'Edge', short: 'EDGE', key: 'Rising edge', color: HUES.red,
      text: 'The clock rises. At that instant all four flip-flops sample their D input together. Because they sample at the same moment, each one takes its neighbour\'s old value, not the new one.' },
    { name: 'Clock to Q', nick: 'move', list: 'Move', short: 'MOVE', key: 'Clock-to-Q', color: HUES.ochre,
      text: 'A short delay after the edge, each Q output changes to the value it sampled. Every bit has moved one place to the right, and the bit at the far end has left the register.' },
    { name: 'Wait', nick: 'hold', list: 'Wait', short: 'WAIT', key: 'Waiting', color: HUES.blue,
      text: 'Nothing changes until the next rising edge, even when the clock falls. The new Q values settle on the next D inputs, ready for the next clock.' },
  ],
  bounds: () => BOUNDS,
  instances: { count: 1, label: 'Register', short: 'Register', offset: [0] },
  driver: {
    inputLabel: 'Serial input',
    inputHint: 'The bits fed in, one per clock, repeating.',
    input: 0.1,
    target: () => 1,
    inputFormat: (x) => patternOf(x).replace(/^(\d{4})/, '$1 '),
    inertia: 2,
    degPerSec: () => 360 / 4,
  },
  // A real register shifts every few nanoseconds; these only slow the drawing down.
  speeds: [4, 2, 1],
  speed: 2,
  speedNames: { 4: 'slow', 2: 'medium', 1: 'fast' },
  layers: [{ key: 'clock', label: 'Clock line', on: true }],
  view: { target: [0, 0.1, 0], dir: [0.3, 0.55, 1], radius: 2.6, radiusFigure: 2.35, radiusCompact: 2.55, minDist: 5, maxDist: 28,
    box: [[-3.1, -0.9, -0.7], [3.1, 1.1, 0.7]] },
  compactCallouts: [1, 2, 4, 6],

  build(kit) {
    const { THREE, part, ghost, M, toon, scene, flash } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const at = (obj, x, y, z = 0) => { obj.position.set(x, y, z); root.add(obj); return obj; };

    // the flip-flops, the wires from each Q to the next D, the serial input and output pins
    X.forEach((x) => at(part(box(0.72, 0.62, 0.62), M.alloy), x, 0));
    X.slice(0, 3).forEach((x) => at(part(box(0.48, 0.07, 0.07), M.steel), x + 0.6, 0.12));
    at(part(box(0.75, 0.07, 0.07), M.steel), X[0] - 0.73, 0.12);          // serial in
    at(part(box(0.75, 0.07, 0.07), M.steel), X[3] + 0.73, 0.12);          // serial out
    at(part(box(0.2, 0.2, 0.2), M.dark), X_IN, 0.12);
    at(part(box(0.2, 0.2, 0.2), M.dark), X_OUT, 0.12);

    // the clock: one line under all four, a branch up to each clock pin
    const clkMat = toon('#ffffff'); clkMat.color.set(M.steel.color);
    const clock = new THREE.Group(); root.add(clock);
    clock.add(part(box(4.4, 0.08, 0.08), clkMat).translateY(-0.62).translateZ(0.2));
    X.forEach((x) => clock.add(part(box(0.07, 0.34, 0.07), clkMat).translateX(x).translateY(-0.45).translateZ(0.2)));
    const flashes = X.map((x) => { const f = flash(0.001); f.position.set(x, -0.3, 0.35); root.add(f); return f; });
    const cases = X.map((x) => at(ghost(box(0.9, 0.8, 0.8)), x, 0));

    // a bit is a token on top: a raised copper coin for 1, a flat grey disc for 0
    const coin = new THREE.CylinderGeometry(0.2, 0.2, 0.09, 28);
    const pool = [0, 1].map((v) => Array.from({ length: 6 }, () => { const t = part(coin, v ? M.copper : M.rubber); root.add(t); return t; }));
    function place(used, v, x, y, scale = 1) {
      const t = pool[v][used[v]++];
      if (!t) return;
      t.visible = true; t.position.set(x, y, 0); t.scale.setScalar(scale);
    }

    function pose(theta, _dt, s) {
      const pat = patternOf(s.input), phi = mod(theta, 360), n = edges(theta);
      clkMat.color.set(phi >= EDGE && phi < FALL ? M.copper.color : M.steel.color);
      flashes.forEach((f) => f.scale.setScalar(phi >= EDGE && phi < EDGE + 30 ? 0.45 * (1 - (phi - EDGE) / 30) + 0.001 : 0.001));
      // before this turn's edge the register shows n edges; after it, the bits travel to their new place
      const moved = phi >= 150;
      const p = moved ? smooth(150, 230, phi) : 0;
      const before = contents(pat, phi >= EDGE ? n - 1 : n), after = contents(pat, phi >= EDGE ? n : n + 1);
      const used = [0, 0];
      pool.flat().forEach((t) => { t.visible = false; });
      const top = 0.36, lift = 0.09;
      if (!moved) {
        before.forEach((v, i) => place(used, v, X[i], top + v * lift));
        place(used, after[0], X_IN, 0.3 + after[0] * lift);                   // the bit waiting at the input
      } else {
        after.forEach((v, i) => { const from = i === 0 ? X_IN : X[i - 1]; place(used, v, from + (X[i] - from) * p, top + v * lift); });
        const out = before[3];                                                  // the bit leaving at the far end
        if (p < 1) place(used, out, X[3] + (X_OUT - X[3]) * p, top + out * lift, 1 - 0.6 * p);
      }
    }
    return {
      root,
      pose,
      setLayer(key, on) { if (key === 'clock') { clock.visible = on; cases.forEach((c) => { c.visible = on; }); } },
      callouts: [
        { n: 1, name: 'Serial input', at: (v) => v.set(X_IN, 0.22, 0.1) },
        { n: 2, name: 'Flip-flop 1 (Q1)', at: (v) => v.set(X[0], -0.1, 0.31) },
        { n: 3, name: 'Q1 feeds D2', at: (v) => v.set(X[0] + 0.6, 0.12, 0.04) },
        { n: 4, name: 'Clock line', at: (v) => v.set(0, -0.62, 0.24) },
        { n: 5, name: 'Flip-flop 4 (Q4)', at: (v) => v.set(X[3], -0.1, 0.31) },
        { n: 6, name: 'A stored bit', at: (v) => v.set(X[1], 0.45, 0) },
        { n: 7, name: 'Serial output', at: (v) => v.set(X_OUT, 0.22, 0.1) },
      ],
      readouts: [
        { label: 'Q1 to Q4', value: ({ s }) => shown(patternOf(s.input), s.theta).join(' ') },
        { label: 'Next input', value: ({ s }) => String(serialBit(patternOf(s.input), edges(s.theta) + 1)) },
        { label: 'Clock', value: ({ s }) => { const phi = mod(s.theta, 360); return phi >= EDGE && phi < FALL ? { text: 'high', cls: 'on' } : 'low'; } },
        { label: 'Edges so far', value: ({ s }) => String(edges(s.theta)) },
      ],
    };
  },
};
