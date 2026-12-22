/**
 * lib/3d/crest.ts — a league tier's crest: a polished, engraved wafer of the tier's material (lib/rank/materials.ts),
 * on the shared stage (lib/3d/stage.ts). Loaded on demand by components/rank/TierCrest.tsx.
 *
 *   makeCrest(host, tier)   turns in to face you, then sways slowly
 *   .sway(on)               the pause button; a still crest draws nothing
 *   .tilt(x, y)             lean towards the pointer, -1 to 1 each way
 *   .melt(to, onCast)       glow, melt, change material while molten (onCast), re-cast as `to`, light the dies one by one
 *
 * One mesh does it all: the wafer and two lumpy drops are the same grid of points (morph targets), so the melt is a
 * blend, and the material's textures are repainted at the moment the metal glows too brightly to see them change.
 */
import { THREE, makeStage, type Handle } from "@/lib/3d/stage";
import { materialOf, type Material } from "@/lib/rank/materials";

export interface Crest { sway(on: boolean): void; tilt(x: number, y: number): void; melt(to: number, onCast?: () => void): void; destroy(): void }
export const MELT_MS = 2900;

const AROUND = 180, TEX = 1024, BUMP = 0.9;
/** The wafer's profile, centre of the face to centre of the back: [radius, height, angle on the drop]. */
const PROFILE: [number, number, number][] = (() => {
  const h = 0.05, b = 0.028, out: [number, number, number][] = [];
  const face = 26, dome = 0.055;
  for (let i = 1; i <= face; i++) { const r = ((1 - b) * i) / face; out.push([r, h + dome * (1 - r * r), (i / face) * 0.46]); }
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); out.push([1 - b + b * Math.sin(a), h - b + b * Math.cos(a), 0.46 + i * 0.006]); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); out.push([1 - b + b * Math.cos(a), -h + b - b * Math.sin(a), 0.5 + i * 0.006]); }
  for (let i = 14; i >= 1; i--) out.push([((1 - b) * i) / 15, -h, 1 - (i / 15) * 0.46]);
  return out;
})();

/** Points for one shape on the shared grid: ring by ring, with one point at each centre. */
function points(at: (ring: number, theta: number) => [number, number, number], front: [number, number, number], back: [number, number, number]) {
  const p = new Float32Array((PROFILE.length * AROUND + 2) * 3);
  p.set(front, 0);
  PROFILE.forEach((_, i) => { for (let j = 0; j < AROUND; j++) p.set(at(i, (j / AROUND) * Math.PI * 2), (1 + i * AROUND + j) * 3); });
  p.set(back, p.length - 3);
  return p;
}

function geometry(): THREE.BufferGeometry {
  const idx: number[] = [], rings = PROFILE.length, last = rings * AROUND + 1;
  for (let j = 0; j < AROUND; j++) {
    const n = (j + 1) % AROUND;
    idx.push(0, 1 + j, 1 + n);
    for (let i = 0; i < rings - 1; i++) {
      const a = 1 + i * AROUND + j, b = 1 + i * AROUND + n, c = a + AROUND, d = b + AROUND;
      idx.push(a, c, b, b, c, d);
    }
    idx.push(last, 1 + (rings - 1) * AROUND + n, 1 + (rings - 1) * AROUND + j);
  }
  const notch = (t: number) => { const d = Math.atan2(Math.sin(t + Math.PI / 2), Math.cos(t + Math.PI / 2)); return 1 - 0.06 * Math.exp(-((d / 0.045) ** 2)); };
  const wafer = points((i, t) => { const [r, z] = PROFILE[i], k = r > 0.8 ? notch(t) : 1; return [r * k * Math.cos(t), r * k * Math.sin(t), z]; }, [0, 0, PROFILE[0][1]], [0, 0, -0.05]);
  const drop = (phase: number) => {
    const R = (phi: number, t: number) => 0.56 * (1 + 0.1 * Math.sin(3 * t + phase) * Math.sin(phi) ** 2 + 0.07 * Math.cos(2 * phi + phase * 1.7));
    const at = (phi: number, t: number): [number, number, number] => { const r = R(phi, t); return [r * Math.sin(phi) * Math.cos(t), r * Math.sin(phi) * Math.sin(t) * 0.94, r * Math.cos(phi)]; };
    return points((i, t) => at(PROFILE[i][2] * Math.PI, t), at(0, 0), at(Math.PI, 0));
  };
  const shapes = [wafer, drop(0), drop(2.6)].map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
  const g = shapes[0], uv = new Float32Array((wafer.length / 3) * 2);
  for (let k = 0; k < wafer.length / 3; k++) { uv[k * 2] = wafer[k * 3] / 2 + 0.5; uv[k * 2 + 1] = wafer[k * 3 + 1] / 2 + 0.5; }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.morphAttributes.position = shapes.slice(1).map((s) => s.getAttribute("position") as THREE.BufferAttribute);
  g.morphAttributes.normal = shapes.slice(1).map((s) => s.getAttribute("normal") as THREE.BufferAttribute);
  return g;
}

// ── Painting the face ─────────────────────────────────────────────────────────
const DIES = 11, CELL = TEX / (DIES + 1);
/** Whole dies inside the wafer's edge, nearest the centre first: the order they light in. */
const DIE_MAP = (() => {
  const out: { x: number; y: number; d: number }[] = [];
  for (let r = 0; r < DIES; r++) for (let c = 0; c < DIES; c++) {
    const x = (c + 0.5) * CELL + CELL / 2, y = (r + 0.5) * CELL + CELL / 2;
    const d = Math.hypot(x - TEX / 2, y - TEX / 2) / (TEX / 2);
    if (d + 0.12 < 0.95) out.push({ x, y, d });
  }
  return out.sort((a, b) => a.d - b.d);
})();

function hexes(g: CanvasRenderingContext2D, size: number) {
  g.beginPath();
  for (let row = -1; row * size * 1.5 < TEX + size; row++) for (let col = -1; col * size * Math.sqrt(3) < TEX + size; col++) {
    const cx = (col + (row % 2 ? 0.5 : 0)) * size * Math.sqrt(3), cy = row * size * 1.5;
    for (let k = 0; k < 3; k++) {     // three sides each; the neighbours draw the others
      const a = Math.PI / 6 + (k * Math.PI) / 3, b = a + Math.PI / 3;
      g.moveTo(cx + size * Math.cos(a), cy + size * Math.sin(a)); g.lineTo(cx + size * Math.cos(b), cy + size * Math.sin(b));
    }
  }
  g.stroke();
}

function symbol(g: CanvasRenderingContext2D, m: Material, font: string) {
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.font = `700 ${TEX * 0.36}px ${font}`;
  g.fillText(m.symbol, TEX / 2, TEX * 0.622);
  g.font = `600 ${TEX * 0.062}px ${font}`;
  g.fillText(String(m.number), TEX / 2, TEX * 0.77);
}

const disc = (g: CanvasRenderingContext2D) => { g.beginPath(); g.arc(TEX / 2, TEX / 2, TEX * 0.31, 0, Math.PI * 2); };
const dies = (g: CanvasRenderingContext2D) => { for (const d of DIE_MAP) g.strokeRect(d.x - CELL / 2, d.y - CELL / 2, CELL, CELL); };

/** The three pictures that make a face: its colour, its engraving, and where the film is. One at a time, so a melt can spread them over frames. */
const PICTURES = {
  color(g: CanvasRenderingContext2D, m: Material, font: string) {
    const shine = g.createLinearGradient(0, 0, TEX, TEX);
    shine.addColorStop(0, m.hi); shine.addColorStop(0.45, m.mid); shine.addColorStop(1, m.mid);
    g.fillStyle = shine; g.fillRect(0, 0, TEX, TEX);
    if (m.grid === "hex") { g.strokeStyle = m.hi; g.lineWidth = 5; hexes(g, 34); }
    else { g.strokeStyle = m.lo; g.lineWidth = 4; dies(g); }
    g.fillStyle = m.grid === "hex" ? m.lo : m.mid; disc(g); g.fill();      // a clear disc behind the symbol, so it reads at every size
    g.lineWidth = 6; g.strokeStyle = m.ink; g.stroke();
    g.fillStyle = m.ink; symbol(g, m, font);
  },
  bump(g: CanvasRenderingContext2D, m: Material, font: string) {
    g.filter = "none"; g.fillStyle = "#909090"; g.fillRect(0, 0, TEX, TEX);
    g.filter = "blur(2.5px)";                // engraved edges slope a little, so they glint instead of flickering
    if (m.grid === "hex") { g.strokeStyle = "#ffffff"; g.lineWidth = 9; hexes(g, 34); }
    else { g.strokeStyle = "#5a5a5a"; g.lineWidth = 7; dies(g); }
    g.fillStyle = "#909090"; disc(g); g.fill();
    g.lineWidth = 12; g.strokeStyle = "#3c3c3c"; g.stroke();
    g.fillStyle = "#303030"; symbol(g, m, font);
  },
  coat(g: CanvasRenderingContext2D, m: Material, font: string) {     // the film stops at the engraving, which keeps the symbol dark and readable
    g.fillStyle = "#fff"; g.fillRect(0, 0, TEX, TEX); g.fillStyle = "#000"; symbol(g, m, font);
  },
};
type Picture = keyof typeof PICTURES;
const ALL: Picture[] = ["color", "bump", "coat"];

/** The room the metal reflects: long softboxes around a dark studio, mostly behind the viewer, where the face looks. */
function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x232a33);
  const panel = (w: number, h: number, x: number, y: number, z: number, glow: number, tint = 0xffffff, roll = 0) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(glow), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); p.rotateZ(roll); room.add(p);
  };
  panel(9, 2.2, -1.5, 4.2, 6.5, 5, 0xffffff, 0.5);       // the key: a long box above the viewer's left shoulder
  panel(1.1, 9, 4.6, 0.5, 6, 3.2, 0xdfeaff, 0.35);       // a tall strip to the right
  panel(5, 0.7, -3.5, -3.4, 6.5, 1.6, 0xfff0dc, 0.2);    // a low warm one
  panel(34, 16, 0, 0, 10, 0.42);                         // the dim wall behind them, wide enough that a turned face never goes black
  panel(8, 3, 0, 9, 0, 4); panel(3, 8, -9, 0, 0, 2.4, 0xcfe0ff); panel(2, 8, 9, 0, -1, 3);
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(room, 0.015).texture;
  room.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
  gen.dispose();
  return tex;
}

const HEAT: [number, number, number, number][] = [[0, 0, 0, 0], [0.3, 0.16, 0.01, 0], [0.55, 0.8, 0.13, 0.01], [0.8, 1.35, 0.42, 0.05], [1, 1.9, 0.85, 0.2]];
/** The colour of metal at a heat from 0 (cold) to 1 (white hot). */
function glow(heat: number, out: THREE.Color) {
  const i = Math.max(1, HEAT.findIndex(([h]) => h >= heat)), a = HEAT[i - 1], b = HEAT[i], k = (heat - a[0]) / (b[0] - a[0]);
  return out.setRGB(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 4;

const canvas = (size = TEX) => Object.assign(document.createElement("canvas"), { width: size, height: size });

export function makeCrest(host: HTMLElement, tier: number, o: { onLost?: () => void; intro?: boolean } = {}): Crest {
  const css = getComputedStyle(host);
  const font = `${css.getPropertyValue("--font-inter").trim() || "Inter"}, sans-serif`;
  const accent = new THREE.Color(`rgb(${css.getPropertyValue("--bf-phosphor").trim().split(/\s+/).join(",") || "0,232,122"})`);

  const face = { color: canvas(), bump: canvas(), coat: canvas() }, power = canvas(TEX / 2);
  const paint = (p: Picture, t: number) => PICTURES[p](face[p].getContext("2d")!, materialOf(t), font);
  const pg = power.getContext("2d")!;
  pg.scale(0.5, 0.5);                      // drawn in the face's own coordinates
  const dark = () => { pg.fillStyle = "#000"; pg.fillRect(0, 0, TEX, TEX); };
  ALL.forEach((p) => paint(p, tier)); dark();

  let env: THREE.Texture | null = null;
  let next: number | null = null, onCast: (() => void) | undefined, painted = 0, swapped = false, melting = -1, lit = 0, swaying = true, clock = 0, intro = o.intro === false ? 1 : 0;
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  let melt: (dt: number) => void = () => {};

  const handle: Handle = makeStage(host, {
    object: true, fps: 60, pose: { az: 0, el: 0, dist: 3.95 }, onLost: o.onLost,
    build(stage) {
      stage.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      stage.renderer.toneMappingExposure = 1.12;
      env = studio(stage.renderer);
      stage.scene.environment = env;

      const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
      const maps = { color: tex(face.color, true), bump: tex(face.bump, false), coat: tex(face.coat, false), power: tex(power, true) };
      const mat = new THREE.MeshPhysicalMaterial({
        map: maps.color, bumpMap: maps.bump, bumpScale: BUMP, emissiveMap: maps.power, emissive: accent.clone(), emissiveIntensity: 0,
        metalness: 1, roughness: 0.2, envMapIntensity: 1.25, iridescence: 1, iridescenceMap: maps.coat, iridescenceIOR: 1.7,
      });
      // Molten metal has no engraving: `melted` fades the painted face to the plain metal.
      const melted = { value: 0 }, plain = { value: new THREE.Color() };
      mat.onBeforeCompile = (s) => {
        s.uniforms.uMelted = melted; s.uniforms.uPlain = plain;
        s.fragmentShader = "uniform float uMelted;\nuniform vec3 uPlain;\n" + s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, uPlain, uMelted);");
      };
      const MIN = 1e-4;                      // at exactly 0 three.js compiles another shader, in the middle of the melt
      let film = 0;
      const dress = (m: Material) => { mat.roughness = m.roughness; mat.iridescence = film = Math.max(MIN, m.film); mat.iridescenceThicknessRange = [m.nm[0], m.nm[1]]; plain.value.set(m.mid); };
      // The film is thinner at the rim, which is what bands the colours on a real wafer.
      const depth = canvas(256), fg = depth.getContext("2d")!, ramp = fg.createRadialGradient(108, 96, 8, 128, 128, 150);
      ramp.addColorStop(0, "#00ff00"); ramp.addColorStop(0.55, "#008800"); ramp.addColorStop(1, "#000000");
      fg.fillStyle = ramp; fg.fillRect(0, 0, 256, 256);
      mat.iridescenceThicknessMap = tex(depth, false);
      dress(materialOf(tier));

      const wafer = new THREE.Mesh(geometry(), mat);
      wafer.morphTargetInfluences = [0, 0];
      const pivot = new THREE.Group(); pivot.add(wafer); stage.scene.add(pivot);

      const halo = canvas(256), hg = halo.getContext("2d")!, disc = hg.createRadialGradient(128, 128, 10, 128, 128, 128);
      disc.addColorStop(0, "rgba(255,255,255,.9)"); disc.addColorStop(0.35, "rgba(255,255,255,.28)"); disc.addColorStop(1, "rgba(255,255,255,0)");
      hg.fillStyle = disc; hg.fillRect(0, 0, 256, 256);
      const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(halo, true), color: 0xff7a1f, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
      aura.position.z = -0.6; aura.scale.setScalar(2.1); stage.scene.add(aura);

      const SPARKS = 70, at = new Float32Array(SPARKS * 3), speed = new Float32Array(SPARKS * 3);
      const dots = new THREE.BufferGeometry(); dots.setAttribute("position", new THREE.BufferAttribute(at, 3));
      const sparkMat = new THREE.PointsMaterial({ size: 0.085, color: 0xffb45e, map: tex(halo, true), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
      const sparks = new THREE.Points(dots, sparkMat); sparks.frustumCulled = false; stage.scene.add(sparks);
      let burst = -1;
      const throwSparks = () => {
        for (let i = 0; i < SPARKS; i++) {
          const a = Math.random() * Math.PI * 2, v = 0.7 + Math.random() * 1.7;
          at.set([0.45 * Math.cos(a), 0.45 * Math.sin(a), 0.2], i * 3);
          speed.set([v * Math.cos(a), v * Math.sin(a) + 0.6, (Math.random() - 0.3) * 0.8], i * 3);
        }
        burst = 0;
      };

      const hot = new THREE.Color();
      melt = (dt) => {
        melting += dt * 1000;
        const x = melting / MELT_MS;
        const heat = smooth(0, 0.3, x) * (1 - smooth(0.5, 0.78, x));
        const liquid = smooth(0.16, 0.42, x) * (1 - smooth(0.5, 0.68, x));
        const wobble = 0.5 + 0.5 * Math.sin(melting / 140);
        wafer.morphTargetInfluences = [liquid * wobble, liquid * (1 - wobble)];
        if (x >= 0.38 && painted < ALL.length) {   // molten: the face isn't showing, so repaint it, one picture a frame
          const p = ALL[painted++];
          paint(p, next!); maps[p].needsUpdate = true;
        }
        if (!swapped && x >= 0.46) {
          swapped = true;
          dress(materialOf(next!));
          throwSparks();
          onCast?.();
        }
        const testing = smooth(0.74, 0.96, x);
        if (testing === 0) {
          if (lit !== -1) { pg.fillStyle = "#fff"; pg.fillRect(0, 0, TEX, TEX); maps.power.needsUpdate = true; lit = -1; }
          mat.emissive.copy(glow(heat, hot)); mat.emissiveIntensity = 1;
        } else {
          if (lit === -1) { dark(); lit = 0; mat.emissive.copy(accent); }
          const upto = Math.round(testing * DIE_MAP.length);
          if (upto > lit || x < 1) {
            pg.fillStyle = "#fff";
            for (; lit < upto; lit++) { const d = DIE_MAP[lit]; if (d.d > 0.63) pg.fillRect(d.x - CELL / 2 + 10, d.y - CELL / 2 + 10, CELL - 20, CELL - 20); }
            maps.power.needsUpdate = true;
          }
          mat.emissiveIntensity = 1.5 * (1 - 0.72 * smooth(0.95, 1, x));
        }
        mat.bumpScale = BUMP * (1 - liquid);
        mat.iridescence = Math.max(MIN, film * (1 - liquid));
        melted.value = Math.min(1, liquid * 1.6);
        aura.material.opacity = 0.75 * heat; aura.scale.setScalar(2.1 + 0.55 * liquid);     // stays inside the canvas
        if (x >= 1) { melting = -1; next = null; }
      };

      return {
        apply() {},
        tick(dt) {
          if (intro < 1) intro = Math.min(1, intro + dt / 1.5);
          if (swaying) clock += dt;
          const k = 1 - Math.exp(-dt * 7);
          lean.x += (lean.tx - lean.x) * k; lean.y += (lean.ty - lean.y) * k;
          const leaning = Math.abs(lean.tx - lean.x) + Math.abs(lean.ty - lean.y) > 0.002;
          if (melting >= 0) melt(dt);
          if (burst >= 0) {
            burst += dt;
            for (let i = 0; i < SPARKS; i++) { speed[i * 3 + 1] -= 3.1 * dt; for (let c = 0; c < 3; c++) at[i * 3 + c] += speed[i * 3 + c] * dt; }
            dots.attributes.position.needsUpdate = true;
            sparkMat.opacity = Math.max(0, 1 - burst / 1.1);
            if (burst > 1.1) burst = -1;
          }
          const turnIn = (1 - easeOut(intro)) * -1.05;
          pivot.rotation.set(-0.1 + 0.07 * Math.sin(clock * 0.61) - lean.y * 0.32, turnIn + 0.4 * Math.sin(clock * 0.45) + lean.x * 0.42, 0);
          pivot.scale.setScalar(0.86 + 0.14 * easeOut(intro));
          return swaying || leaning || intro < 1 || melting >= 0 || burst >= 0;
        },
      };
    },
  });
  handle.request();

  return {
    sway(on) { swaying = on; handle.request(); },
    tilt(x, y) { lean.tx = x; lean.ty = y; handle.request(); },
    melt(to, cast) { next = to; onCast = cast; painted = 0; swapped = false; melting = 0; handle.request(); },
    destroy() { env?.dispose(); handle.destroy(); },
  };
}
