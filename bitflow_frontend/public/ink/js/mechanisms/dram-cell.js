/* =========================================================================
   DRAM cell: hold, read, restore (Academy: Memories, "SRAM and DRAM").
   One access transistor and one trench capacitor on a bit line, with the sense
   amplifier at the bottom. The cell stores a 1; the turn shows it leaking, being
   read (charge sharing with the half-charged bit line), sensed, rewritten, and the
   bit line reset. Holding for too long leaks enough that the 1 is read as a 0.
   The drawing squeezes milliseconds of holding and nanoseconds of reading into one
   turn; the voltages and ratios are rounded, the order of events is the real one.
   ========================================================================= */
import { HUES, mod, clamp01, smooth, BLUEPRINT } from '../kit.js';

// ---------- the model: everything from the angle and the refresh interval ----------
export const VDD = 1.2;
export const CB_OVER_CS = 4;               // the bit line is about 4x the cell's capacitance
export const MARGIN = 0.02;                // the sense amplifier needs ±2% of VDD to decide
const TAU_MS = 222;                        // charge time constant: about 75% left after 64 ms
export const BOUNDS = [0, 150, 200, 260];  // hold, share, sense, precharge
/** The slider: time between refreshes. */
export const refreshMs = (x) => Math.round(8 + 152 * clamp01(x));
const ease = (a, b, phi) => smooth(a, b, phi);

/** Charge left on the cell (0..1 of a full 1) at the end of holding for `ms`. */
export const held = (ms) => Math.exp(-ms / TAU_MS);
/** Bit line after charge sharing with a cell at `q`, the bit line starting at 1/2. */
export const shared = (q) => (q + 0.5 * CB_OVER_CS) / (1 + CB_OVER_CS);
/** What the sense amplifier decides from the shared bit line. */
export const readsAs = (ms) => (shared(held(ms)) > 0.5 + MARGIN ? 1 : 0);

/** The state at an angle: cell charge q, bit line b (0..1 of VDD), word line on, and the read result so far. */
export function cell(phi, ms) {
  const p = mod(phi, 360), q0 = held(ms), s = shared(q0), r = readsAs(ms);
  if (p < 150) return { q: Math.exp((-ms * (p / 150)) / TAU_MS), b: 0.5, word: false, read: null };
  if (p < 200) { const k = ease(150, 185, p); return { q: q0 + (s - q0) * k, b: 0.5 + (s - 0.5) * k, word: true, read: null }; }
  if (p < 260) { const k = ease(200, 245, p); return { q: s + (r - s) * k, b: s + (r - s) * k, word: true, read: r }; }
  const k = ease(270, 330, p);
  return { q: r, b: r + (0.5 - r) * k, word: false, read: r };
}

export default {
  id: 'dram-cell',
  meta: {
    pageTitle: 'How a DRAM cell is read and refreshed',
    fig: 'Fig. 18',
    caption: 'DRAM cell · hold, read, restore',
    title: 'How a DRAM cell remembers, and forgets',
    lede: 'One transistor and one capacitor per bit. Reading it destroys it, so every read writes it back.',
    titleBlock: { title: 'DRAM cell', dwg: 'BF-ACAD-18' },
    alt: 'Interactive 3D drawing of a DRAM cell: a bit line on the left, an access transistor under a word line, and a trench capacitor holding the charge',
    layout: 'figure',
  },
  cycle: 360,
  start: 40,
  phases: [
    { name: 'Hold', nick: 'wait', list: 'Hold', short: 'HOLD', key: 'Hold', color: HUES.grey,
      text: 'The word line is off, so the access transistor cuts the capacitor off from the bit line. The stored charge slowly leaks away. A real cell waits milliseconds here; the drawing squeezes that into part of one turn.' },
    { name: 'Share', nick: 'share', list: 'Share', short: 'SHARE', key: 'Charge sharing', color: HUES.blue,
      text: 'The word line turns the transistor on. The capacitor shares its charge with the bit line, which was waiting at half the supply. The bit line moves only a little, because it is about four times bigger than the cell.' },
    { name: 'Sense and restore', nick: 'sense', list: 'Sense', short: 'SENSE', key: 'Sense and restore', color: HUES.red,
      text: 'The sense amplifier sees whether the bit line ended up above or below halfway and drives it all the way there. The word line is still on, so this refills the capacitor: reading a DRAM cell also rewrites it. If too much charge leaked, the 1 is read, and rewritten, as a 0.' },
    { name: 'Precharge', nick: 'reset', list: 'Reset', short: 'RESET', key: 'Precharge', color: HUES.ochre,
      text: 'The word line turns off and traps the restored charge. The bit line is pulled back to half the supply, ready for the next read. Each turn of the drawing starts from a freshly stored 1.' },
  ],
  bounds: () => BOUNDS,
  instances: { count: 1, label: 'Cell', short: 'Cell', offset: [0] },
  driver: {
    inputLabel: 'Refresh every',
    inputHint: 'How long the cell waits between reads. Real chips refresh every 64 ms.',
    input: 0.37,
    target: () => 1,
    inputFormat: (x) => `${refreshMs(x)} ms`,
    inertia: 2,
    degPerSec: () => 360 / 7,
  },
  speeds: [4, 2, 1],
  speed: 2,
  speedNames: { 4: 'slow', 2: 'medium', 1: 'fast' },
  layers: [{ key: 'substrate', label: 'Silicon', on: true }],
  view: { target: [-0.1, -0.35, 0], dir: [0.55, 0.42, 1], radius: 2.1, radiusFigure: 1.95, radiusCompact: 2.15, minDist: 4, maxDist: 24,
    box: [[-2.0, -2.0, -0.6], [1.7, 1.3, 0.6]] },
  compactCallouts: [1, 2, 4, 5, 6],

  build(kit) {
    const { THREE, part, ghost, M, toon, stream, scene, inkRing } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const at = (obj, x, y, z = 0) => { obj.position.set(x, y, z); root.add(obj); return obj; };
    const level = (color) => toon(color, { transparent: true, opacity: 0.6, depthWrite: false });

    // silicon, the access transistor, the word line across its gate
    const sub = at(ghost(box(3.4, 0.9, 1.2)), 0, -0.55);
    at(part(box(0.55, 0.3, 0.5), M.dark), -0.75, -0.25);                  // drain (to the bit line)
    at(part(box(0.55, 0.3, 0.5), M.dark), 0.45, -0.25);                   // source (to the capacitor)
    const OFF = new THREE.Color(BLUEPRINT ? '#24395a' : '#e6eaf0'), ON = new THREE.Color(M.copper.color);
    const chMat = toon('#ffffff'); chMat.color.copy(OFF);
    at(part(box(0.65, 0.22, 0.5), chMat), -0.15, -0.29);                   // channel
    at(part(box(0.62, 0.03, 0.56), M.ceramic, { outline: false }), -0.15, -0.165);   // gate oxide
    const wordMat = toon('#ffffff'); wordMat.color.set(M.steel.color);
    at(part(box(0.5, 0.14, 2.0), wordMat), -0.15, -0.08);                  // word line, also the gate

    // the trench capacitor going down into the silicon, and its charge
    at(part(new THREE.CylinderGeometry(0.24, 0.24, 1.7, 28, 1, true), M.glass, { edges: 0, outline: false }), 0.95, -1.0);
    at(inkRing(0.24, -0.15), 0.95, 0); at(inkRing(0.24, -1.85), 0.95, 0);
    at(part(box(0.55, 0.08, 0.3), M.steel), 0.7, -0.14);                  // strap from source to capacitor
    const qMat = level('#ffffff');
    const qCol = at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 24), qMat), 0.95, -1.0);

    // the bit line: a contact up from the drain, the line itself as a level gauge, the sense amplifier
    at(part(box(0.12, 0.42, 0.12), M.steel), -0.75, 0.05);
    at(part(box(0.95, 0.1, 0.12), M.steel), -1.17, 0.27);
    at(part(new THREE.CylinderGeometry(0.17, 0.17, 2.4, 28, 1, true), M.glass, { edges: 0, outline: false }), -1.65, -0.2);
    at(inkRing(0.17, 1.0), -1.65, 0); at(inkRing(0.17, -1.4), -1.65, 0);
    at(part(box(0.06, 0.02, 0.5), M.dark, { outline: false }), -1.65, -0.2, 0);   // the halfway mark
    const bMat = level('#ffffff');
    const bCol = at(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 24), bMat), -1.65, -0.2);
    const ampMat = toon('#ffffff'); ampMat.color.set(M.alloy.color);
    at(part(new THREE.CylinderGeometry(0.02, 0.36, 0.42, 3).rotateZ(Math.PI), ampMat), -1.65, -1.68);   // amplifier, a triangle

    // charge moving between the cell and the bit line while the word line is on
    const V = (x, y, z = 0.3) => new THREE.Vector3(x, y, z);
    const flow = stream([V(-1.65, 0.27), V(-0.75, 0.27), V(-0.75, -0.2), V(-0.15, -0.2), V(0.45, -0.2), V(0.95, -0.14), V(0.95, -0.5)], HUES.blue, { count: 22, parent: root });

    let last = null;
    function pose(theta, _dt, s) {
      const ms = refreshMs(s.input), phi = mod(theta, 360), c = cell(phi, ms);
      let k = 0; BOUNDS.forEach((b, j) => { if (phi >= b) k = j; });
      const col = [HUES.grey, HUES.blue, HUES.red, HUES.ochre][k];
      const hq = Math.max(0.02, c.q) * 1.66;
      qCol.scale.y = hq; qCol.position.y = -1.83 + hq / 2;
      const hb = Math.max(0.02, c.b) * 2.36;
      bCol.scale.y = hb; bCol.position.y = -1.38 + hb / 2;
      qMat.color.set(col); bMat.color.set(col);
      chMat.color.copy(OFF).lerp(ON, c.word ? 1 : 0);
      wordMat.color.set(c.word ? M.copper.color : M.steel.color);
      ampMat.color.set(c.read == null ? M.alloy.color : col);
      // dots run from the fuller side to the emptier one, as fast as the levels are still moving
      let d = last == null ? 0 : theta - last;
      if (Math.abs(d) > 180) d = 0;
      last = theta;
      const pull = c.word ? c.b - c.q : 0;
      flow.mat.opacity = c.word ? clamp01(Math.abs(pull) * 6 + 0.15) : 0;
      flow.mat.color.set(col);
      flow.advance(-Math.sign(pull) * Math.abs(d) * 0.008);
    }
    return {
      root,
      pose,
      setLayer(key, on) { if (key === 'substrate') sub.visible = on; },
      callouts: [
        { n: 1, name: 'Bit line', at: (v) => v.set(-1.65, 0.7, 0.15) },
        { n: 2, name: 'Word line (gate)', at: (v) => v.set(-0.15, -0.02, 0.9) },
        { n: 3, name: 'Access transistor', at: (v) => v.set(0.1, -0.3, 0.26) },
        { n: 4, name: 'Storage capacitor', at: (v) => v.set(1.18, -1.1, 0.05) },
        { n: 5, name: 'Stored charge', at: (v) => v.set(0.95, -1.6, 0.2) },
        { n: 6, name: 'Sense amplifier', at: (v) => v.set(-1.4, -1.68, 0.2) },
        { n: 7, name: 'Halfway level', at: (v) => v.set(-1.4, -0.2, 0.1) },
        { n: 8, name: 'Silicon', at: (v) => v.set(1.65, -0.6, 0.5) },
      ],
      readouts: [
        { label: 'Stored charge', value: ({ phi, s }) => `${Math.round(cell(phi, refreshMs(s.input)).q * 100)}%` },
        { label: 'Bit line', value: ({ phi, s }) => `${(cell(phi, refreshMs(s.input)).b * VDD).toFixed(2)} V` },
        { label: 'Word line', value: ({ phi, s }) => (cell(phi, refreshMs(s.input)).word ? { text: 'on', cls: 'on' } : 'off') },
        { label: 'Read as', value: ({ phi, s }) => { const r = cell(phi, refreshMs(s.input)).read; return r == null ? 'not yet' : r === 1 ? '1' : { text: '0, the bit is lost', cls: 'hot' }; } },
      ],
    };
  },
};
