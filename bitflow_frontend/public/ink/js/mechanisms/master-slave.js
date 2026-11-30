/* =========================================================================
   Master-slave D flip-flop (Academy: Latches and Flip-Flops).
   Two D latches back to back. The master is open while the clock is low and
   follows D; the slave is open while the clock is high and copies the master.
   At the rising edge the master shuts on whatever D was, so Q changes once per
   clock. D changes twice a turn, once while the clock is low (it gets in) and
   once while it is high (the shut master keeps it out). Everything is worked
   out from the angle, so stepping and scrubbing back run it backwards too.
   ========================================================================= */
import { HUES, mod, clamp01, smooth } from '../kit.js';

// ---------- the model ----------
export const EDGE = 180;                          // the clock rises here (low before, high after)
export const BOUNDS = [0, EDGE, 200, 240];        // master follows, edge, slave copies, hold
export const D_LOW = 90, D_HIGH = 300;            // where D changes: once with the clock low, once high
export const PATTERNS = ['01101001', '01010110', '00111100'];
export const patternOf = (x) => PATTERNS[Math.min(PATTERNS.length - 1, Math.floor(clamp01(x) * PATTERNS.length))];
const passed = (theta, at) => (theta >= at ? Math.floor((theta - at) / 360) + 1 : 0);
/** How many times D has changed by this angle; D is the pattern at that index, repeating. */
export const dIndex = (theta) => passed(theta, D_LOW) + passed(theta, D_HIGH);
export const dAt = (pattern, theta) => +pattern[dIndex(theta) % pattern.length];
/** Rising edges passed. */
export const edges = (theta) => passed(theta, EDGE);
/** What edge k (0-based) caught: D just before it, the value it took while the clock was low. */
export const caught = (pattern, k) => +pattern[(2 * k + 1) % pattern.length];
/** The master: follows D while the clock is low, holds what the edge caught while it is high. */
export function master(pattern, theta) {
  return mod(theta, 360) < EDGE ? dAt(pattern, theta) : caught(pattern, edges(theta) - 1);
}
/** Q, the slave's output: it changes a short clock-to-Q delay after each rising edge, and only then. */
export function q(pattern, theta) {
  const phi = mod(theta, 360), n = edges(theta), shownEdges = phi >= EDGE && phi < 200 ? n - 1 : n;
  return shownEdges >= 1 ? caught(pattern, shownEdges - 1) : 0;
}
export const clockHigh = (theta) => mod(theta, 360) >= EDGE;

const X_D = -2.15, X_M = -0.75, X_S = 0.75, X_Q = 2.15, GATE_M = -1.48, GATE_S = 0;

export default {
  id: 'master-slave',
  meta: {
    pageTitle: 'How a master-slave flip-flop catches one edge',
    fig: 'Fig. 15',
    caption: 'Master-slave D flip-flop · two latches, opposite clocks',
    title: 'How two latches make a flip-flop that changes only on the edge',
    lede: 'The master listens while the clock is low, the slave while it is high, and they are never open together.',
    titleBlock: { title: 'Master-slave D flip-flop', dwg: 'BF-ACAD-15' },
    alt: 'Interactive 3D drawing of a master-slave D flip-flop: a D input, a master latch, a slave latch and a Q output in a row, each latch with a gate that opens on its half of the clock',
    layout: 'figure',
  },
  cycle: 360,
  start: 40,
  phases: [
    { name: 'Master follows', nick: 'listen', list: 'Follow', short: 'FOLLOW', key: 'Master follows', color: HUES.blue,
      text: "The clock is low. The master's gate is open, so the master copies D and follows it when it changes. The slave's gate is shut, so Q keeps the value from the last edge." },
    { name: 'Rising edge', nick: 'catch', list: 'Edge', short: 'EDGE', key: 'Rising edge', color: HUES.red,
      text: "The clock rises. The master's gate shuts on whatever D was at that instant, and the slave's gate opens. The two gates are never open together, so D never has a straight path to Q." },
    { name: 'Slave copies', nick: 'pass', list: 'Copy', short: 'COPY', key: 'Slave copies', color: HUES.ochre,
      text: 'With its gate open, the slave copies the master. After a short clock-to-Q delay, Q shows the bit the edge caught.' },
    { name: 'Hold', nick: 'shut', list: 'Hold', short: 'HOLD', key: 'Holding', color: HUES.grey,
      text: "The clock stays high. D can change now, but the master's gate is shut, so the change gets nowhere and Q stays put. Only the next rising edge can change Q." },
  ],
  bounds: () => BOUNDS,
  instances: { count: 1, label: 'Flip-flop', short: 'Flip-flop', offset: [0] },
  driver: {
    inputLabel: 'D input',
    inputHint: 'The values D takes, two per clock: one while the clock is low, one while it is high.',
    input: 0.1,
    target: () => 1,
    inputFormat: (x) => patternOf(x).replace(/^(\d{4})/, '$1 '),
    inertia: 2,
    degPerSec: () => 360 / 4,
  },
  // A real flip-flop does this in a few tens of picoseconds; these only slow the drawing down.
  speeds: [4, 2, 1],
  speed: 2,
  speedNames: { 4: 'slow', 2: 'medium', 1: 'fast' },
  layers: [{ key: 'clock', label: 'Clock lines', on: true }],
  view: { target: [0, 0.15, 0], dir: [0.3, 0.55, 1], radius: 2.6, radiusFigure: 2.05, radiusCompact: 2.55, minDist: 5, maxDist: 28,
    box: [[-2.6, -0.9, -0.7], [2.6, 1.3, 0.7]] },
  compactCallouts: [1, 8],

  build(kit) {
    const { THREE, part, ghost, M, toon, scene, flash } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const at = (obj, x, y, z = 0) => { obj.position.set(x, y, z); root.add(obj); return obj; };

    // the two latches, the wires D to master, master to slave, slave to Q, and the pins
    [X_M, X_S].forEach((x) => at(part(box(0.78, 0.62, 0.62), M.alloy), x, 0));
    at(part(box(1.0, 0.07, 0.07), M.steel), (X_D + X_M) / 2 - 0.1, 0.12);
    at(part(box(0.72, 0.07, 0.07), M.steel), (X_M + X_S) / 2, 0.12);
    at(part(box(0.98, 0.07, 0.07), M.steel), (X_S + X_Q) / 2 + 0.1, 0.12);
    at(part(box(0.2, 0.2, 0.2), M.dark), X_D, 0.12);
    at(part(box(0.2, 0.2, 0.2), M.dark), X_Q, 0.12);
    const cases = [X_M, X_S].map((x) => at(ghost(box(0.96, 0.82, 0.82)), x, 0));

    // each latch's gate: a plate across its input wire, raised while that latch is open
    const gateM = at(part(box(0.08, 0.5, 0.5), M.copper), GATE_M, 0.12);
    const gateS = at(part(box(0.08, 0.5, 0.5), M.copper), GATE_S, 0.12);

    // the clock: straight to the slave, through an inverter (the ring) to the master
    const clkMat = toon('#ffffff'); clkMat.color.set(M.steel.color);
    const clock = new THREE.Group(); root.add(clock);
    clock.add(part(box(3.0, 0.08, 0.08), clkMat).translateY(-0.62).translateZ(0.2));
    [X_M, X_S].forEach((x) => clock.add(part(box(0.07, 0.34, 0.07), clkMat).translateX(x).translateY(-0.45).translateZ(0.2)));
    const ring = part(new THREE.TorusGeometry(0.07, 0.025, 10, 24), M.dark);
    ring.position.set(X_M, -0.3, 0.2); clock.add(ring);
    const flashM = flash(0.001), flashS = flash(0.001);
    flashM.position.set(GATE_M, 0.5, 0.3); flashS.position.set(GATE_S, 0.5, 0.3); root.add(flashM, flashS);

    // a bit is a token: a raised copper coin for 1, a flat grey disc for 0
    const coin = new THREE.CylinderGeometry(0.2, 0.2, 0.09, 28);
    const pool = [0, 1].map((v) => Array.from({ length: 5 }, () => { const t = part(coin, v ? M.copper : M.rubber); root.add(t); return t; }));
    function place(used, v, x, y) {
      const t = pool[v][used[v]++];
      if (!t) return;
      t.visible = true; t.position.set(x, y, 0);
    }

    function pose(theta, _dt, s) {
      const pat = patternOf(s.input), phi = mod(theta, 360), high = clockHigh(theta);
      clkMat.color.set(high ? M.copper.color : M.steel.color);
      // after each clock change one gate shuts fully before the other starts to open, so they are never open together
      const openM = phi < EDGE ? smooth(8, 16, phi) : 1 - smooth(EDGE, EDGE + 10, phi);
      const openS = phi < EDGE ? 1 - smooth(0, 8, phi) : smooth(EDGE + 10, EDGE + 20, phi);
      gateM.position.y = 0.12 + 0.62 * openM;
      gateS.position.y = 0.12 + 0.62 * openS;
      const pulse = phi >= EDGE && phi < EDGE + 25 ? 0.4 * (1 - (phi - EDGE) / 25) + 0.001 : 0.001;
      flashM.scale.setScalar(pulse); flashS.scale.setScalar(pulse);

      pool.flat().forEach((t) => { t.visible = false; });
      const used = [0, 0], top = 0.36, lift = 0.09, pin = 0.3;
      const d = dAt(pat, theta), m = master(pat, theta), qv = q(pat, theta);
      place(used, d, X_D, pin + d * lift);
      // the master's coin slides in from D while its gate is open and D has just changed
      if (phi >= D_LOW && phi < D_LOW + 40) { const p = smooth(D_LOW, D_LOW + 40, phi); place(used, m, X_D + (X_M - X_D) * p, top + m * lift); }
      else place(used, m, X_M, top + m * lift);
      // after the edge the slave's coin slides over from the master
      if (phi >= 200 && phi < 240) { const p = smooth(200, 240, phi); place(used, qv, X_M + (X_S - X_M) * p, top + qv * lift); }
      else place(used, qv, X_S, top + qv * lift);
      place(used, qv, X_Q, pin + qv * lift);
    }
    return {
      root,
      pose,
      setLayer(key, on) { if (key === 'clock') { clock.visible = on; cases.forEach((c) => { c.visible = on; }); } },
      callouts: [
        { n: 1, name: 'D input', at: (v) => v.set(X_D, 0.22, 0.1) },
        { n: 2, name: 'Master latch', at: (v) => v.set(X_M, -0.1, 0.31) },
        { n: 3, name: 'Master gate, open while the clock is low', at: (v) => v.set(GATE_M, 0.4, 0.25) },
        { n: 4, name: 'Clock line', at: (v) => v.set(0.6, -0.62, 0.24) },
        { n: 5, name: "Inverter on the master's clock", at: (v) => v.set(X_M, -0.3, 0.27) },
        { n: 6, name: 'Slave latch', at: (v) => v.set(X_S, -0.1, 0.31) },
        { n: 7, name: 'Slave gate, open while the clock is high', at: (v) => v.set(GATE_S, 0.4, 0.25) },
        { n: 8, name: 'Q output', at: (v) => v.set(X_Q, 0.22, 0.1) },
      ],
      readouts: [
        { label: 'D', value: ({ s }) => String(dAt(patternOf(s.input), s.theta)) },
        { label: 'Master', value: ({ s }) => String(master(patternOf(s.input), s.theta)) },
        { label: 'Q', value: ({ s }) => String(q(patternOf(s.input), s.theta)) },
        { label: 'Clock', value: ({ s }) => (clockHigh(s.theta) ? { text: 'high', cls: 'on' } : 'low') },
      ],
    };
  },
};
