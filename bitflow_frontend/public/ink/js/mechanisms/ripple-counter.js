/* =========================================================================
   4-bit ripple counter (Academy: Counters).
   Four toggle flip-flops. Only the first sees the clock; each of the others is
   clocked by the output before it and toggles when that output falls from 1
   to 0. One turn of the driver is one clock period. Each flip-flop takes one
   clock-to-Q delay, so a carry ripples along and the count passes through wrong
   values before it settles. The count is worked out from how many edges the
   angle has passed, so stepping and scrubbing back run it backwards too.
   ========================================================================= */
import { HUES, mod, clamp01 } from '../kit.js';

// ---------- the model ----------
export const DELAY = 40;                          // one flip-flop's clock-to-Q delay, in degrees
export const BITS = 4;
export const BOUNDS = [0, DELAY, 2 * DELAY, 3 * DELAY, 4 * DELAY, 5 * DELAY];   // edge, bits 0 to 3, settled
/** The count chosen with the slider: what the counter holds just before the next edge. */
export const startOf = (x) => Math.min(15, Math.floor(clamp01(x) * 16));
/** Rising clock edges passed: one at the start of every turn, the first at theta = 0. */
export const edges = (theta) => (theta >= 0 ? Math.floor(theta / 360) + 1 : 0);
/** The settled count after n edges. The drawing starts after edge 1, showing the start count. */
export const settled = (start, n) => (((start + n - 1) % 16) + 16) % 16;
/** How many flip-flops have had time to answer this turn's edge. */
export const responded = (theta) => Math.min(BITS, Math.floor(mod(theta, 360) / DELAY));
/** The count the outputs actually show: low bits already updated, high bits still waiting for the carry. */
export function shown(start, theta) {
  const n = edges(theta), before = settled(start, n - 1), after = settled(start, n), low = (1 << responded(theta)) - 1;
  return (after & low) | (before & ~low & 15);
}
export const clockHigh = (theta) => mod(theta, 360) < 180;
const bin = (v) => v.toString(2).padStart(4, '0');

const X = [-1.8, -0.6, 0.6, 1.8];                 // flip-flop centres: bit 0 on the left, next to the clock
const X_CLK = -2.9;

export default {
  id: 'ripple-counter',
  meta: {
    pageTitle: 'How a ripple counter counts',
    fig: 'Fig. 16',
    caption: 'Ripple counter · four toggle flip-flops, each clocking the next',
    title: 'How a ripple counter counts, and why it is briefly wrong',
    lede: 'Only the first flip-flop hears the clock. Every other one waits for its neighbour.',
    titleBlock: { title: '4-bit ripple counter', dwg: 'BF-ACAD-16' },
    alt: "Interactive 3D drawing of a 4-bit ripple counter: four toggle flip-flops in a row, the clock wired only to the first, each output wired to the next flip-flop's clock",
    layout: 'figure',
  },
  cycle: 360,
  start: 220,
  phases: [
    { name: 'Clock edge', nick: 'tick', list: 'Edge', short: 'EDGE', key: 'Clock edge', color: HUES.red,
      text: "The clock rises, but only the first flip-flop hears it. Its output can't change at once: there is a short clock-to-Q delay first. For now the count still shows the old value." },
    { name: 'Bit 0 toggles', nick: 'one', list: 'Bit 0', short: 'BIT 0', key: 'Rippling', color: HUES.ochre,
      text: 'Bit 0 flips, as it does on every clock. If it fell from 1 to 0, that fall is the clock for bit 1, which now starts its own delay.' },
    { name: 'Bit 1 toggles', nick: 'two', list: 'Bit 1', short: 'BIT 1', key: 'Rippling', color: HUES.ochre,
      text: 'Bit 1 flips if bit 0 fell. Until it has, the count reads a value that is neither the old count nor the new one. A fall here clocks bit 2.' },
    { name: 'Bit 2 toggles', nick: 'three', list: 'Bit 2', short: 'BIT 2', key: 'Rippling', color: HUES.ochre,
      text: 'Bit 2 flips if bit 1 fell. Going from 0111 to 1000, the count passes 0110, 0100 and 0000 on the way, one wrong value per delay.' },
    { name: 'Bit 3 toggles', nick: 'four', list: 'Bit 3', short: 'BIT 3', key: 'Rippling', color: HUES.ochre,
      text: "Bit 3 flips if bit 2 fell. The worst case waits four delays, one per flip-flop, which is why a long ripple counter can't run fast if you need to read it." },
    { name: 'Settled', nick: 'done', list: 'Settled', short: 'SETTLED', key: 'Settled', color: HUES.blue,
      text: 'Every flip-flop has had time to answer, so the count is right again. It stays put until the next rising edge.' },
  ],
  bounds: () => BOUNDS,
  instances: { count: 1, label: 'Counter', short: 'Counter', offset: [0] },
  driver: {
    inputLabel: 'Start count',
    inputHint: 'The count before the next edge. Try 0111 or 1111 to see the longest ripple.',
    input: 7.5 / 16,
    target: () => 1,
    inputFormat: (x) => bin(startOf(x)),
    inertia: 2,
    degPerSec: () => 360 / 5,
  },
  // A real counter ripples in nanoseconds; these only slow the drawing down.
  speeds: [4, 2, 1],
  speed: 2,
  speedNames: { 4: 'slow', 2: 'medium', 1: 'fast' },
  layers: [{ key: 'clock', label: 'Clock wiring', on: true }],
  view: { target: [-0.3, 0.1, 0], dir: [0.3, 0.55, 1], radius: 2.6, radiusFigure: 2.05, radiusCompact: 2.55, minDist: 5, maxDist: 28,
    box: [[-3.1, -0.9, -0.7], [2.4, 1.1, 0.7]] },
  compactCallouts: [1, 6],

  build(kit) {
    const { THREE, part, ghost, M, toon, scene, flash } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const at = (obj, x, y, z = 0) => { obj.position.set(x, y, z); root.add(obj); return obj; };

    X.forEach((x) => at(part(box(0.72, 0.62, 0.62), M.alloy), x, 0));
    const cases = X.map((x) => at(ghost(box(0.9, 0.8, 0.8)), x, 0));

    // each output's wire runs under the row into the next flip-flop's clock pin, copper while it is 1
    const wireMats = X.slice(0, 3).map(() => { const m = toon('#ffffff'); m.color.set(M.steel.color); return m; });
    const wiring = new THREE.Group(); root.add(wiring);
    X.slice(0, 3).forEach((x, i) => {
      wiring.add(part(box(0.07, 0.5, 0.07), wireMats[i]).translateX(x + 0.2).translateY(-0.45).translateZ(0.2));
      wiring.add(part(box(0.87, 0.07, 0.07), wireMats[i]).translateX(x + 0.6).translateY(-0.7).translateZ(0.2));
      wiring.add(part(box(0.07, 0.5, 0.07), wireMats[i]).translateX(X[i + 1] - 0.2).translateY(-0.45).translateZ(0.2));
    });
    // the clock goes to the first flip-flop only
    const clkMat = toon('#ffffff'); clkMat.color.set(M.steel.color);
    wiring.add(part(box(0.9, 0.08, 0.08), clkMat).translateX(X_CLK + 0.5).translateY(-0.2).translateZ(0.2));
    at(part(box(0.2, 0.2, 0.2), M.dark), X_CLK, -0.2, 0.2);
    const flashes = X.map((x) => { const f = flash(0.001); f.position.set(x, 0.55, 0.3); root.add(f); return f; });

    // a bit is a token on top: a raised copper coin for 1, a flat grey disc for 0
    const coin = new THREE.CylinderGeometry(0.2, 0.2, 0.09, 28);
    const coins = X.map((x) => [0, 1].map((v) => { const t = part(coin, v ? M.copper : M.rubber); t.position.set(x, 0.36 + v * 0.09, 0); root.add(t); return t; }));

    function pose(theta, _dt, s) {
      const start = startOf(s.input), phi = mod(theta, 360), now = shown(start, theta);
      const n = edges(theta), changed = settled(start, n - 1) ^ settled(start, n);
      clkMat.color.set(clockHigh(theta) ? M.copper.color : M.steel.color);
      for (let i = 0; i < BITS; i++) {
        const b = (now >> i) & 1;
        coins[i][0].visible = !b; coins[i][1].visible = !!b;
        if (i < 3) wireMats[i].color.set(b ? M.copper.color : M.steel.color);
        const t = (i + 1) * DELAY;   // a flash where a bit has just flipped
        flashes[i].scale.setScalar((changed >> i) & 1 && phi >= t && phi < t + 25 ? 0.45 * (1 - (phi - t) / 25) + 0.001 : 0.001);
      }
    }
    return {
      root,
      pose,
      setLayer(key, on) { if (key === 'clock') { wiring.visible = on; cases.forEach((c) => { c.visible = on; }); } },
      callouts: [
        { n: 1, name: 'Clock input', at: (v) => v.set(X_CLK, -0.2, 0.3) },
        { n: 2, name: 'Flip-flop 0 (bit 0)', at: (v) => v.set(X[0], -0.1, 0.31) },
        { n: 3, name: 'Q0 clocks flip-flop 1', at: (v) => v.set(X[0] + 0.6, -0.7, 0.24) },
        { n: 4, name: 'Flip-flop 1 (bit 1)', at: (v) => v.set(X[1], -0.1, 0.31) },
        { n: 5, name: 'Flip-flop 2 (bit 2)', at: (v) => v.set(X[2], -0.1, 0.31) },
        { n: 6, name: 'Flip-flop 3 (bit 3)', at: (v) => v.set(X[3], -0.1, 0.31) },
        { n: 7, name: 'A stored bit', at: (v) => v.set(X[1], 0.45, 0) },
      ],
      readouts: [
        { label: 'Count shown', value: ({ s }) => { const v = shown(startOf(s.input), s.theta); return `${bin(v)} (${v})`; } },
        { label: 'Should be', value: ({ s }) => { const v = settled(startOf(s.input), edges(s.theta)); return v === shown(startOf(s.input), s.theta) ? `${bin(v)} (${v})` : { text: `${bin(v)} (${v})`, cls: 'on' }; } },
        { label: 'Clock', value: ({ s }) => (clockHigh(s.theta) ? { text: 'high', cls: 'on' } : 'low') },
        { label: 'Edges counted', value: ({ s }) => String(Math.max(0, edges(s.theta) - 1)) },   // the drawing starts just after edge 1
      ],
    };
  },
};
