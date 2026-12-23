/**
 * components/sumo/ring3d.ts — the sumo ring in 3D: a clay ring with a white rim, and two robots with a chip on their backs,
 * lamps that light with what they see, and a blade in front. It shows moments from lib/sumo/ring.ts and works nothing out
 * itself, except how a robot that has lost topples off the edge. 1 unit is 100 mm.
 */
import { THREE, canvasTexture, makeStage, type Handle } from "@/lib/3d/stage";
import { studio } from "@/lib/3d/studio";
import { RIM, RING, ROBOT, type Moment } from "@/lib/sumo/ring";

const U = 0.01, TOP = 0.62, R = ROBOT * U;
export interface Film { frames: [Moment, Moment][]; /** Who topples at the end: 0, 1, both or neither. */ out: [boolean, boolean] }
export interface Show {
  /** Show this moment (in ticks, part ticks too) in the next frame. Past the last one, whoever is out falls. */
  at(film: Film, tick: number): void;
  colours(a: string, b: string): void;
  destroy(): void;
}

function robot() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const std = (color: string, o: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, ...o });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; body.add(o); return o; };
  const paint = std("#ffffff", { roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.3 }), dark = std("#15181b", { roughness: 0.6 }), steel = std("#cfd4d9", { metalness: 1, roughness: 0.28 });
  add(new THREE.CylinderGeometry(R * 0.93, R * 0.96, 0.17, 56), dark, 0, 0.16, 0);
  // The shell: a low dome with a flat back for the chip.
  const shape = [[0, 0.22], [0.9, 0.22], [0.93, 0.27], [0.88, 0.37], [0.7, 0.47], [0.56, 0.5], [0, 0.5]].map(([r, y]) => new THREE.Vector2(r * R, y));
  add(new THREE.LatheGeometry(shape, 56), paint);
  // The blade in front, open at the back.
  const blade = add(new THREE.CylinderGeometry(R * 0.97, R * 1.04, 0.24, 40, 1, true, Math.PI / 2 - 0.85, 1.7), std("#cfd4d9", { metalness: 1, roughness: 0.25, side: THREE.DoubleSide }), 0, 0.14, 0); blade.receiveShadow = false;
  // The chip that drives it, legs and all.
  add(new THREE.BoxGeometry(0.34, 0.06, 0.34), std("#0c0e10", { roughness: 0.35 }), -0.03, 0.53, 0);
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.015, 0.016), steel, 24), m = new THREE.Matrix4();
  for (let i = 0; i < 24; i++) { const side = i >> 3, k = ((i & 7) - 3.5) * 0.038; if (side < 2) m.makeRotationY(Math.PI / 2).setPosition(-0.03 + k, 0.512, side ? 0.19 : -0.19); else m.makeRotationY(0).setPosition(-0.03 - 0.19, 0.512, k); legs.setMatrixAt(i, m); }
  body.add(legs);
  const wheels = [1, -1].map((side) => {
    const w = new THREE.Group(); w.position.set(0, 0.13, side * -R * 0.86); body.add(w);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 28), std("#0e0f10", { roughness: 0.95 })), hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 6), steel);
    tyre.rotation.x = hub.rotation.x = Math.PI / 2; tyre.castShadow = true; w.add(tyre, hub); return w;
  });
  const lamp = (color: string) => new THREE.MeshStandardMaterial({ color: "#1a1d20", emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.3 });
  /** left, ahead, right: an eye on the front of the shell for each. */
  const eyes = [0.72, 0, -0.72].map((a) => { const l = lamp("#eafff4"); const e = add(new THREE.SphereGeometry(0.062, 20, 14), l, Math.cos(a) * R * 0.86, 0.36, -Math.sin(a) * R * 0.86); e.castShadow = false; return l; });
  /** The rim sensors: front left, front right, back left, back right. */
  const feet = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([f, s]) => { const l = lamp("#ff4a2e"); const o = add(new THREE.BoxGeometry(0.07, 0.03, 0.07), l, f * 0.3, 0.262, s * -0.3); o.rotation.y = Math.PI / 4; o.castShadow = false; return l; });
  return {
    g, body, paint,
    set(p: Moment, q: Moment, k: number, wheel: [number, number]) {
      const turn = Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a));
      g.position.set((p.x + (q.x - p.x) * k) * U, TOP, -(p.y + (q.y - p.y) * k) * U); g.rotation.y = p.a + turn * k;
      wheels[0].rotation.z = -wheel[0]; wheels[1].rotation.z = -wheel[1];
      [p.senses.left, p.senses.ahead, p.senses.right].forEach((v, i) => { eyes[i].emissiveIntensity = v ? 0.5 + v * 0.35 : 0; });
      feet.forEach((f, i) => { f.emissiveIntensity = (p.senses.rim >> (3 - i)) & 1 ? 2.6 : 0; });
    },
  };
}

export function makeRing(host: HTMLElement, o: { onLost?: () => void; tick?: (dt: number) => boolean } = {}): Show & { play(): void } {
  const bots = [robot(), robot()];
  const handle: Handle = makeStage(host, {
    pose: { az: 0, el: 40, dist: 10.9, target: [0, 0.2, 0.15] }, azLimit: 170, background: "#07090a", fps: 60, onLost: o.onLost,
    build(stage) {
      const { scene, renderer } = stage;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
      scene.environment = studio(renderer, true); scene.environmentIntensity = 0.32;
      for (const l of scene.children.filter((c) => (c as THREE.Light).isLight)) (l as THREE.Light).intensity *= 0.22;
      const spot = new THREE.SpotLight("#fff3e0", 330, 30, 0.42, 0.55, 2); spot.position.set(3.5, 12, 4.5); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02; spot.shadow.camera.near = 6; spot.shadow.camera.far = 20; scene.add(spot, spot.target);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ color: "#0b0e0f", roughness: 0.85 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      scene.fog = new THREE.Fog("#07090a", 13, 26);
      const r = RING * U;
      const top = canvasTexture(1024, 1024, (g) => {
        const c = 512, s = c / r, circle = (rr: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.arc(c, c, rr * s, 0, 7); g.fill(); };
        circle(r, "#f3f1ea"); circle((RING - RIM) * U, "#23211f");
        // Swept clay: faint rings, as a broom leaves them.
        for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(255,236,210,${0.012 + (i % 3) * 0.009})`; g.lineWidth = 2.5; g.beginPath(); g.arc(c, c, 10 + i * 10.2, 0, 7); g.stroke(); }
        g.fillStyle = "#cfc9bd"; for (const x of [-0.45, 0.45]) g.fillRect(c + x * s - 5, c - 0.6 * s, 10, 1.2 * s);
        g.fillStyle = "rgba(235,228,214,.34)"; g.font = "700 40px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("BITFLOW", c, c + 2.35 * s); g.fillText("GATE SUMO", c, c - 2.2 * s);
      });
      const side = new THREE.MeshStandardMaterial({ color: "#6b5136", roughness: 0.95 }), face = new THREE.MeshStandardMaterial({ map: top, roughness: 0.82 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.32, TOP, 128), [side, face, side]); ring.position.y = TOP / 2; ring.rotation.y = Math.PI / 2; ring.receiveShadow = ring.castShadow = true; scene.add(ring);
      // The straw rope around the edge of the clay.
      const rope = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.055, 12, 160), new THREE.MeshStandardMaterial({ color: "#b99a5f", roughness: 0.95 })); rope.rotation.x = Math.PI / 2; rope.position.y = TOP - 0.05; rope.castShadow = rope.receiveShadow = true; scene.add(rope);
      for (const b of bots) scene.add(b.g);
      return { apply() {}, tick: (dt) => o.tick?.(dt) ?? false };
    },
  });
  /** How far each wheel has turned by each tick, so that scrubbing backwards turns them back. */
  let film: Film | null = null, spun: Float32Array | null = null;
  return {
    at(f, tick) {
      if (f !== film) { film = f; spun = new Float32Array(f.frames.length * 4); f.frames.forEach((pair, i) => { if (i) pair.forEach((m, b) => { spun![i * 4 + b * 2] = spun![i * 4 - 4 + b * 2] + m.l * 0.055; spun![i * 4 + b * 2 + 1] = spun![i * 4 - 3 + b * 2] + m.r * 0.055; }); }); }
      const last = f.frames.length - 1, i = Math.min(last, Math.floor(tick)), j = Math.min(last, i + 1), k = tick - i, over = Math.max(0, tick - last) / 100;
      bots.forEach((b, n) => {
        b.set(f.frames[i][n], f.frames[j][n], Math.min(1, k), [spun![i * 4 + n * 2], spun![i * 4 + n * 2 + 1]]);
        b.body.rotation.set(0, 0, 0); b.body.position.set(0, 0, 0);
        if (!f.out[n] || !over) return;
        // Over the edge: on it goes, tipping outwards, down to the floor.
        const m = f.frames[last][n], away = Math.atan2(m.y, m.x), t = Math.min(over, 0.62), drop = Math.min(TOP - 0.05, 4.4 * t * t * 1.6), lean = Math.min(1.15, t * 2.6), dir = away - m.a;
        b.g.position.x += Math.cos(away) * t * 1.35; b.g.position.z -= Math.sin(away) * t * 1.35; b.g.position.y = TOP - drop + Math.sin(lean) * 0.18;
        b.body.rotation.set(Math.sin(dir) * lean, 0, -Math.cos(dir) * lean, "YXZ");
      });
    },
    colours(a, b) { [a, b].forEach((c, i) => { const hsl = { h: 0, s: 0, l: 0 }, p = bots[i].paint.color.set(c); p.getHSL(hsl); p.setHSL(hsl.h, hsl.s, hsl.l * 0.72); }); handle.request(); },
    play: handle.request,
    destroy: handle.destroy,
  };
}
