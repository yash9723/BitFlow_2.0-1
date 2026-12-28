/**
 * components/lab/scene/world.ts — the bench in 3D: a board (boards.ts), the parts beside it (modules.ts), the wires between
 * them and the probes clipped on, with light, soft shadows and a camera that frames whatever is there. Draws only when
 * something changed. Drag the bench to turn it, scroll to zoom; what a press on a button, key, knob, pin or part does is
 * reported through WorldEvents.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { photo } from "@/lib/3d/photo";
import { studio } from "@/lib/3d/studio";
import { reducedMotion, softwareGl } from "@/lib/3d/stage";
import { VIEWS, type ViewId } from "@/lib/lab/boards3d";
import { BOARD_HALF, REACH, SIZE, fits, isModule, type ModuleKind, type Placed } from "@/lib/lab/layout";
import { SOCKETS, SOCKET_Y, buildLab, loadModel, socketAt } from "./boards";
import { REAL } from "./real";
import { BTN_X, DIGIT_X, DISPLAY_Z, FRONT, LED_X, LED_Z, SW_X, TOP, canvasTexture, glowTexture, makeKit, noParts, type Kit, type Parts } from "./kit";
import { MODULES, onMat, type Module } from "./modules";

/** A wire from a part's pin to a port of the design (or some of its bits). */
export interface Wire { part: string; pin: string; port: string }
/** A probe on a pin of a part, or on a port at the header. */
export interface Probe { at: { part: string; pin: string } | { port: string }; colour: string }
export interface WorldEvents {
  /** Something done to a part: a button held, a key, the knob turned. */
  send(part: string, message: unknown): void;
  onButton(i: number, down: boolean): void;
  onSwitch(i: number): void;
  /** Only on a bench that can be rearranged. */
  onMove?(id: string, x: number, z: number): void;
  onSelect?(id: string | null): void;
  onPin?(part: string, pin: string): void;
  onWire?(part: string, pin: string, port: string): void;
  onStatus?(text: string | null): void;
}
export interface World {
  setParts(parts: Placed[]): void;
  /** `ports`: what the header's label strip says, left to right. */
  setWires(wires: Wire[], ports: string[]): void;
  setProbes(probes: Probe[]): void;
  select(id: string | null): void;
  /** What the engine reports, by part. */
  update(views: Record<string, unknown>): void;
  /** Fly to one part, or back out to everything (null). */
  focus(id: string | null): void;
  /** Fly to the chip and take its lid off, with this picture on the die; resolves when that's done. */
  openChip(die: HTMLCanvasElement): Promise<void>;
  /** The chip view has taken over: show the whole bench again (small, in its corner), lid still off. */
  leaveChip(): void;
  closeChip(): void;
  /** The point of the bench under a point of the page. */
  at(clientX: number, clientY: number): { x: number; z: number } | null;
  destroy(): void;
}

const WIRE = ["#e5484d", "#f5a524", "#f7e04b", "#30a46c", "#3e8bff", "#a06bff", "#f2f2f2", "#8d6b4a", "#ff7ac3", "#48d1cc"];
export const wireColour = (i: number) => WIRE[i % WIRE.length];

const same = (a: unknown, b: unknown): boolean => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i])));
type Pick = { kind: "btn" | "sw" | "key"; i: number } | { kind: "knob" | "robot" | "body" } | { kind: "pin"; pin: string } | { kind: "socket"; port: string };

export function makeWorld(el: HTMLElement, view: ViewId, colours: string, events: () => WorldEvents): World {
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const soft = softwareGl(), renderer = new THREE.WebGLRenderer({ antialias: !soft, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const dom = renderer.domElement;
  dom.style.touchAction = "none"; dom.style.width = dom.style.height = "100%"; dom.style.display = "block";
  dom.setAttribute("aria-hidden", "true");
  el.appendChild(dom);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0d0c");
  scene.environment = studio(renderer, true); scene.environmentIntensity = soft ? 0.6 : 0.36;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 160);
  const controls = new OrbitControls(camera, dom);
  controls.enablePan = false; controls.maxPolarAngle = 1.38; controls.enableDamping = false;
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.3); sun.position.set(-7, 15, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight(0x9fc4ff, 0.45); fill.position.set(9, 7, -5);
  if (soft) scene.add(sun, sun.target, fill);
  /** With a graphics card, a photographer's light (lib/3d/photo.ts); without one, a lamp and a few pixels. */
  const kits = new Map<string, { kit: Kit; group: THREE.Object3D }>(), shot = soft ? null : photo(renderer, scene, camera, () => [...kits.values()].flatMap(({ kit, group }) => kit.lamps.map((l) => (group.position.lengthSq() ? { ...l, at: l.at.clone().add(group.position) } : l))), "#0a0d0c"); if (shot) renderer.toneMapping = THREE.NoToneMapping;

  // The bench: a cutting mat that fades into the dark
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, transparent: true, map: canvasTexture(2048, 2048, (g) => {
    g.fillStyle = "#161b1a"; g.fillRect(0, 0, 2048, 2048);
    for (let i = 0; i <= 128; i++) { const major = i % 4 === 0; g.strokeStyle = major ? "rgba(140,190,170,.1)" : "rgba(140,190,170,.035)"; g.lineWidth = major ? 1.6 : 1; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, 2048); g.moveTo(0, i * 16); g.lineTo(2048, i * 16); g.stroke(); }
    const fade = g.createRadialGradient(1024, 960, 300, 1024, 960, 760); fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(1, "rgba(0,0,0,0)");
    g.globalCompositeOperation = "destination-in"; g.fillStyle = fade; g.fillRect(0, 0, 2048, 2048);
  }) }));
  desk.rotation.x = -Math.PI / 2; desk.position.y = -0.3; desk.receiveShadow = true; scene.add(desk);

  /** `rest`: milliseconds left to the page between two pictures. None, unless drawing one holds everything else up. */
  let alive = true, frame = 0, last = 0, asked = 0, late = 0, waits = 0, quality = 3, rest = 0;
  const glowTex = glowTexture(), board = new THREE.Group(); scene.add(board);
  const ask = () => { if (alive) { asked = performance.now(); frame = requestAnimationFrame(draw); } };
  const more = () => { if (!frame && alive) ask(); };
  const request = () => { shot?.glow(); if (!frame && alive) { if (rest) frame = window.setTimeout(ask, rest); else ask(); } };
  const plain = () => { sun.castShadow = false; renderer.shadowMap.needsUpdate = true; renderer.setPixelRatio(0.6); };
  /** A device that can't keep up gets fewer pixels, then no shadows, then fewer pixels again, and then pauses between the pictures. */
  const keepUp = () => {
    late += performance.now() - asked;
    if (++waits < 24) return;
    if (late / waits > 45 && !quality) rest = Math.min(400, rest + late / waits);
    if (late / waits > 45 && quality) {
      quality--;
      if (quality === 1) { sun.castShadow = false; renderer.shadowMap.needsUpdate = true; }
      renderer.setPixelRatio(quality === 2 ? Math.min(1, renderer.getPixelRatio()) : quality === 1 ? renderer.getPixelRatio() : 0.6);
    }
    late = waits = 0;
  };
  if (soft) { quality = 0; rest = 120; plain(); }      // no graphics card: people need to type and click more than it needs to be smooth
  const moved = () => { renderer.shadowMap.needsUpdate = true; shot?.changed(); request(); };
  dom.addEventListener("webglcontextrestored", () => { events().onStatus?.(null); moved(); });      // the browser took the graphics away (a phone short of memory) and gave them back

  // ── Camera: frames what's on the bench ──
  const goal = { pos: new THREE.Vector3(), target: new THREE.Vector3(), on: false };
  let focused: string | null = null, touched = false;
  /** The lid: how far off it is, where it's going, and who to tell. `near`: the camera is at the chip. */
  const lid = { t: 0, to: 0, near: false, done: null as (() => void) | null };
  /** The board itself, once it's there. */
  const outline3 = new THREE.Box3();
  const spots = new Map<string, { at: Placed; group: THREE.Group; module: Module }>();
  const extent = () => {
    const box = new THREE.Box3();
    if (lid.near && parts.chip) { const { x, z, size } = parts.chip, r = size * 0.62; return box.set(new THREE.Vector3(x - r, 0, z - r), new THREE.Vector3(x + r, 0.4, z + r)); }
    if (focused && spots.has(focused)) { const { at } = spots.get(focused)!, [w, d] = SIZE[at.kind as ModuleKind]; return box.set(new THREE.Vector3(at.x - w / 2, 0, at.z - d / 2), new THREE.Vector3(at.x + w / 2, at.kind === "screen" ? 4.6 : 0.6, at.z + d / 2)); }
    if (outline3.isEmpty()) box.set(new THREE.Vector3(-BOARD_HALF.x, 0, view === "lab" ? -BOARD_HALF.z : -2.6), new THREE.Vector3(BOARD_HALF.x, 0.5, view === "lab" ? BOARD_HALF.z : 2.6)); else box.copy(outline3);
    for (const { at } of spots.values()) { const [w, d] = SIZE[at.kind as ModuleKind]; box.expandByPoint(new THREE.Vector3(at.x - w / 2, 0, at.z - d / 2)); box.expandByPoint(new THREE.Vector3(at.x + w / 2, at.kind === "screen" ? 4.4 : 0.6, at.z + d / 2)); }
    return box;
  };
  /** The nearest place, in a direction, from which a box fits the canvas and sits in its middle. */
  const place = (dir: THREE.Vector3) => {
    const box = extent(), target = box.getCenter(new THREE.Vector3()); target.y = Math.min(target.y, 1.4);
    const forward = dir.clone().negate().normalize(), right = forward.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), up = right.clone().cross(forward), v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), h = v * camera.aspect, corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)); let dist = 20;
    for (let k = 0; k < 8; k++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const c of corners) { const p = c.clone().sub(target), depth = dist + p.dot(forward), x = p.dot(right) / (depth * h), y = p.dot(up) / (depth * v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      target.addScaledVector(right, ((x0 + x1) / 2) * dist * h).addScaledVector(up, ((y0 + y1) / 2 + 0.03) * dist * v); dist = Math.max(4, dist * Math.max((x1 - x0) / 1.86, (y1 - y0) / 1.66));
    }
    controls.minDistance = Math.min(4, dist * 0.4); controls.maxDistance = dist * 1.8;
    return { target, pos: target.clone().addScaledVector(dir.clone().normalize(), dist) };
  };
  const frameAll = (instant: boolean) => {
    const near = focused && spots.get(focused)?.at.kind === "screen";
    const p = place(near ? new THREE.Vector3(0, 0.42, 1) : lid.near ? new THREE.Vector3(0.12, 1.9, 1) : spots.size ? new THREE.Vector3(0, 0.95, 1) : new THREE.Vector3(-0.2, 1.02, 1));
    goal.pos.copy(p.pos); goal.target.copy(p.target); goal.on = true;
    if (instant || reducedMotion()) { camera.position.copy(p.pos); controls.target.copy(p.target); goal.on = false; controls.update(); }
    request();
  };
  controls.addEventListener("start", () => { goal.on = false; touched = true; });
  controls.addEventListener("change", request);

  function draw(now: number) {
    frame = 0;
    if (!alive) return;
    if (!shot) keepUp();
    const dt = Math.min(rest ? 0.4 : 0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (goal.on) {
      const k = 1 - Math.exp(-dt * 5.5);
      camera.position.lerp(goal.pos, k); controls.target.lerp(goal.target, k);
      if (camera.position.distanceTo(goal.pos) < 0.02) { goal.on = false; last = 0; }
      controls.update();
    }
    const lifting = lid.t !== lid.to;
    if (lifting) {
      const s = Math.sign(lid.to - lid.t); lid.t = reducedMotion() ? lid.to : Math.max(0, Math.min(1, lid.t + (s * dt) / 0.75));
      parts.chip?.lift(lid.t * lid.t * (3 - 2 * lid.t)); renderer.shadowMap.needsUpdate = true; shot?.changed();
    }
    if (lid.done && !goal.on && lid.t === lid.to) { lid.done(); lid.done = null; }
    const better = shot ? shot.draw(controls.target) : (renderer.render(scene, camera), false);
    if (goal.on || lifting) request(); else { last = 0; if (better) more(); }
  }
  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); shot?.size(s.x, s.y); } camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!touched) frameAll(true);
    request();
  };
  const observer = new ResizeObserver(resize); observer.observe(el);

  /** The sun's shadow covers what's there and no more, which keeps it sharp. */
  const light = () => {
    const all = extent(), c = all.getCenter(new THREE.Vector3()), r = Math.max(all.max.x - all.min.x, all.max.z - all.min.z) / 2 + 2.5, cam = sun.shadow.camera;
    sun.target.position.set(c.x, 0, c.z); sun.position.set(c.x - 7, 15, c.z + 6);
    shot?.frame(new THREE.Vector3(c.x, 0, c.z), r); cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 40; cam.updateProjectionMatrix();
    moved();
  };

  // ── The board ──
  let parts: Parts = noParts(), lastViews: Record<string, unknown> = {};
  const showBoard = (v: Record<string, unknown>) => {
    (v.leds as number[] | undefined)?.forEach((b, i) => parts.leds[i]?.(b));
    const rgb = v.rgb as number[] | undefined; if (rgb) parts.rgb?.(rgb[0], rgb[1], rgb[2]);
    (v.digits as number[][] | undefined)?.forEach((segs, d) => segs.forEach((b, s) => parts.digits[d]?.[s]?.(b)));
    if (typeof v.buttons === "number") parts.buttons.forEach((set, i) => set(!!((v.buttons as number) >> i & 1)));
    if (typeof v.switches === "number") parts.switches.forEach((set, i) => set(!!((v.switches as number) >> i & 1)));
  };
  const def = VIEWS.find((d) => d.id === view) ?? VIEWS[0], kit = makeKit(board, glowTex); kits.set("", { kit, group: board });
  const ready = (p: Parts) => { parts = p; const m = new THREE.Box3(); outline3.makeEmpty(); board.updateMatrixWorld(true); board.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.halo && !((o as THREE.Mesh).material as THREE.Material).transparent) outline3.union(m.setFromObject(o)); }); outline3.min.y = Math.max(0, outline3.min.y); if (p.half) outline3.intersect(m.set(new THREE.Vector3(-p.half[0], 0, -p.half[1]), new THREE.Vector3(p.half[0], 9, p.half[1]))); showBoard(lastViews); events().onStatus?.(null); light(); if (!touched) frameAll(true); };
  if (def.model) {
    events().onStatus?.(`Loading the ${def.name}…`);
    loadModel(kit, def.model, def).then((p) => { if (alive) { board.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent) m.castShadow = m.receiveShadow = true; }); ready(p); } })
      .catch(() => { if (alive) { ready(buildLab(kit, colours)); events().onStatus?.(`Couldn't load the ${def.name} model; showing the lab board.`); } });
  } else ready(REAL[view]?.(kit) ?? buildLab(kit, colours));

  // ── Parts, wires and probes ──
  const dispose = (root: THREE.Object3D) => root.traverse((o) => {
    const m = o as THREE.Mesh; m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { for (const t of Object.values(mat)) if (t instanceof THREE.Texture && t !== glowTex && t !== scene.environment) t.dispose(); mat.dispose(); }
    (m as THREE.InstancedMesh).isInstancedMesh && (m as THREE.InstancedMesh).dispose();
  });
  const cables = new THREE.Group(), clips = new THREE.Group(), tape = new THREE.Group(); scene.add(cables, clips, tape);
  let wires: Wire[] = [], ports: string[] = [], probes: Probe[] = [], selected: string | null = null;
  const hidden = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.02, 1)), new THREE.LineBasicMaterial({ color: "#2bff88" })); outline.visible = false; scene.add(outline);
  const pinAt = (part: string, pin: string) => { const s = spots.get(part), p = s?.module.pins[pin]; return p ? p.clone().add(s!.group.position) : null; };
  /** Where to clip a probe for a port that goes to a part on the board. */
  const onBoard = (port: string): THREE.Vector3 | null => {
    const digit = /^(?:hex|seg)([0-3])$/.exec(port);
    return digit ? new THREE.Vector3(DIGIT_X(+digit[1]) + 0.3, 0.5, DISPLAY_Z + 0.75) : port === "led" ? new THREE.Vector3(LED_X(0) + 0.3, 0.2, LED_Z) : port === "rgb" ? new THREE.Vector3(-0.2, 0.2, LED_Z) : port === "btn" ? new THREE.Vector3(BTN_X(0) + 0.5, 0.35, FRONT - 0.4) : port === "sw" ? new THREE.Vector3(SW_X(0) + 0.35, 0.3, FRONT - 0.45) : port === "tx" || port === "rx" ? new THREE.Vector3(-5.2, 0.4, -1.5) : null;
  };
  const socket = (port: string) => { const i = ports.indexOf(port); if (i < 0 || i >= SOCKETS) return null; const [x, z] = socketAt(slot(i)); return new THREE.Vector3(x, SOCKET_Y, z); };
  /** Ports spread along the header, so their labels can be read. */
  const spread = () => Math.max(1, Math.min(4, Math.floor((SOCKETS - 1) / Math.max(1, ports.length - 1))));
  const slot = (i: number) => Math.round((SOCKETS - 1 - (ports.length - 1) * spread()) / 2) + i * spread();
  const tube = (a: THREE.Vector3, b: THREE.Vector3, colour: string, r: number, lift = 1) => {
    const h = (0.3 + a.distanceTo(b) * 0.09) * lift, up = (v: THREE.Vector3, dy: number) => v.clone().setY(v.y + dy);
    const mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + h);
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, up(a, h * 0.55), mid, up(b, h * 0.55), b]), 40, r, 8), new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.45, clearcoat: 0.4 }));
    m.castShadow = true; return m;
  };
  const housing = (at: THREE.Vector3, w = 0.12) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, w), new THREE.MeshStandardMaterial({ color: "#121315", roughness: 0.5 })); m.position.copy(at).setY(at.y + 0.12); m.castShadow = true; return m; };
  const rewire = () => {
    dispose(cables); cables.clear();
    wires.forEach((w, i) => {
      const a = pinAt(w.part, w.pin), b = socket(w.port); if (!a || !b) return;
      cables.add(tube(a, b, wireColour(i), 0.045), housing(a), housing(b));
    });
    reclip();
  };
  const reclip = () => {
    dispose(clips); clips.clear();
    probes.forEach((p) => {
      const at = "port" in p.at ? socket(p.at.port) ?? onBoard(p.at.port) : pinAt(p.at.part, p.at.pin); if (!at) return;
      const mat = new THREE.MeshPhysicalMaterial({ color: p.colour, roughness: 0.35, clearcoat: 0.6 }), g = new THREE.Group(); g.position.copy(at).setY(at.y + 0.3); g.rotation.z = 0.35; g.rotation.x = -0.25;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.62, 6, 16), mat), tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 14), new THREE.MeshStandardMaterial({ color: "#ccd0d4", metalness: 1, roughness: 0.25 }));
      body.position.y = 0.42; tip.position.y = -0.02; tip.rotation.x = Math.PI; body.castShadow = tip.castShadow = true; g.add(body, tip); clips.add(g);
    });
    moved();
  };
  const relabel = () => {
    dispose(tape); tape.clear();
    if (view !== "lab") return;
    ports.slice(0, SOCKETS).forEach((name, i) => {
      const [x, z] = socketAt(slot(i)), hit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.5), hidden); hit.position.set(x, TOP + 0.35, z); hit.userData = { kind: "socket", port: name };
      // Label-maker tape on the header's front face.
      const w = Math.min(1.15, spread() * 0.326 - 0.05), px = Math.round(w * 260);
      const text = canvasTexture(px, 78, (g) => { g.fillStyle = "#f4f1e6"; g.fillRect(0, 0, px, 78); g.fillStyle = "#15171a"; g.font = "700 50px ui-monospace, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(name, px / 2, 42, px - 14); });
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.3), new THREE.MeshStandardMaterial({ map: text, roughness: 0.7 }));
      tag.position.set(x, TOP + 0.3, z + 0.176);
      tape.add(hit, tag);
    });
  };
  const mark = () => {
    const s = selected ? spots.get(selected) : undefined; outline.visible = !!s;
    if (s) { const [w, d] = SIZE[s.at.kind as ModuleKind]; outline.scale.set(w + 0.2, 1, d + 0.2); outline.position.set(s.at.x, -0.27, s.at.z); }
    request();
  };
  const seat = (s: { at: Placed; group: THREE.Group }) => s.group.position.set(s.at.x, -0.2, s.at.z);

  // ── Pointer ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.2);
  const aim = (x: number, y: number) => { const r = dom.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const floor = (x: number, y: number) => { aim(x, y); const p = new THREE.Vector3(); return ray.ray.intersectPlane(ground, p) ? p : null; };
  const pick = (x: number, y: number): { part: string | null; what: Pick } | null => {
    aim(x, y);
    const targets = [...parts.pickable, ...tape.children.filter((o) => o.userData.kind), ...[...spots.values()].map((s) => s.group)];
    for (const hit of ray.intersectObjects(targets, true)) {
      let id: string | null = null;
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.part) { id = o.userData.part; break; }
      const what = hit.object.userData.kind ? (hit.object.userData as Pick) : id ? ({ kind: "body" } as Pick) : null;
      if (!what || (what.kind === "body" && (hit.object as THREE.Sprite).isSprite)) continue;
      return { part: id, what };
    }
    return null;
  };
  type Held = { kind: "btn"; i: number } | { kind: "key"; id: string; i: number } | { kind: "knob"; id: string; x: number; y: number; from: number } | { kind: "robot"; id: string } | { kind: "move"; id: string; dx: number; dz: number; moved: boolean } | { kind: "wire"; id: string; pin: string; line: THREE.Mesh | null };
  let held: Held | null = null;
  const down = (e: PointerEvent) => {
    const hit = pick(e.clientX, e.clientY), ev = events();
    if (!hit) { ev.onSelect?.(null); return; }
    const { part, what } = hit;
    if (what.kind === "socket" || (what.kind === "body" && !ev.onMove)) return;
    controls.enabled = false;
    if (what.kind === "btn") { held = { kind: "btn", i: what.i }; ev.onButton(what.i, true); }
    else if (what.kind === "sw") ev.onSwitch(what.i);
    else if (what.kind === "key") { held = { kind: "key", id: part!, i: what.i }; ev.send(part!, { key: what.i, down: true }); }
    else if (what.kind === "knob") held = { kind: "knob", id: part!, x: e.clientX, y: e.clientY, from: Number(lastViews[part!]) || 0 };
    else if (what.kind === "robot") held = { kind: "robot", id: part! };
    else if (what.kind === "pin") { if (ev.onWire) held = { kind: "wire", id: part!, pin: what.pin, line: null }; ev.onPin?.(part!, what.pin); }
    else { const s = spots.get(part!)!, p = floor(e.clientX, e.clientY); if (p) held = { kind: "move", id: part!, dx: s.at.x - p.x, dz: s.at.z - p.z, moved: false }; ev.onSelect?.(part!); }
    dom.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!held) { if (e.buttons === 0) { const h = pick(e.clientX, e.clientY)?.what.kind; dom.style.cursor = !h || (h === "body" && !events().onMove) || h === "socket" ? "grab" : h === "body" ? "move" : h === "pin" ? "crosshair" : "pointer"; } return; }
    if (held.kind === "knob") events().send(held.id, Math.max(0, Math.min(255, Math.round(held.from + (e.clientX - held.x) - (e.clientY - held.y)))));
    else if (held.kind === "robot") { const p = floor(e.clientX, e.clientY), s = spots.get(held.id); if (p && s) events().send(held.id, onMat(p.x - s.at.x, p.z - s.at.z)); }
    else if (held.kind === "move") {
      const p = floor(e.clientX, e.clientY), s = spots.get(held.id); if (!p || !s) return;
      const x = Math.round(Math.max(-REACH, Math.min(REACH, p.x + held.dx)) * 4) / 4, z = Math.round(Math.max(-REACH, Math.min(REACH, p.z + held.dz)) * 4) / 4;
      if ((x === s.at.x && z === s.at.z) || !fits(s.at.kind as ModuleKind, x, z, [...spots.values()].map((o) => o.at).filter((o) => o.id !== s.at.id))) return;
      s.at = { ...s.at, x, z }; held.moved = true; seat(s); rewire(); mark();
    } else if (held.kind === "wire") {
      const from = pinAt(held.id, held.pin), p = floor(e.clientX, e.clientY); if (!from || !p) return;
      if (held.line) { scene.remove(held.line); dispose(held.line); }
      held.line = tube(from, p.setY(0.5), "#2bff88", 0.04, 0.6); scene.add(held.line); request();
    }
  };
  const up = (e: PointerEvent) => {
    const h = held; held = null; controls.enabled = true;
    if (!h) return;
    const ev = events();
    if (h.kind === "btn") ev.onButton(h.i, false);
    else if (h.kind === "key") ev.send(h.id, { key: h.i, down: false });
    else if (h.kind === "move" && h.moved) { const s = spots.get(h.id); if (s) { ev.onMove?.(h.id, s.at.x, s.at.z); light(); } }
    else if (h.kind === "wire") {
      if (h.line) { scene.remove(h.line); dispose(h.line); request(); }
      const to = e.type === "pointerup" ? pick(e.clientX, e.clientY)?.what : undefined;
      if (to?.kind === "socket") ev.onWire?.(h.id, h.pin, to.port);
    }
  };
  dom.addEventListener("pointerdown", down); dom.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  const lost = (e: Event) => { e.preventDefault(); events().onStatus?.("The 3D view stopped: this device ran out of graphics memory. Reload the page to get it back."); };
  dom.addEventListener("webglcontextlost", lost);
  resize();

  return {
    setParts(next) {
      const had = [...spots.keys()].join();
      for (const [id, s] of spots) if (!next.some((p) => p.id === id && p.kind === s.at.kind)) { scene.remove(s.group); dispose(s.group); spots.delete(id); kits.delete(id); if (focused === id) focused = null; }
      for (const at of next) {
        if (!isModule(at.kind)) continue;
        const s = spots.get(at.id);
        if (s) { s.at = at; seat(s); continue; }
        const group = new THREE.Group(); group.userData.part = at.id;
        const partKit = makeKit(group, glowTex), made3d = MODULES[at.kind](partKit); kits.set(at.id, { kit: partKit, group });
        for (const [pin, p] of Object.entries(made3d.pins)) { const hit = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.75, 0.4), hidden); hit.position.copy(p).setY(p.y - 0.15); hit.userData = { kind: "pin", pin }; group.add(hit); }
        const made = { at, group, module: made3d }; spots.set(at.id, made); seat(made); scene.add(group);
        if (at.id in lastViews) made3d.show(lastViews[at.id]);
      }
      rewire(); mark(); light();
      if (had !== [...spots.keys()].join() && !touched) frameAll(!had);
    },
    setWires(next, names) { wires = next; if (!same(names, ports)) { ports = names; relabel(); } rewire(); },
    setProbes(next) { probes = next; reclip(); },
    select(id) { selected = id; mark(); },
    update(views) {
      let shadow = false, change = false;
      for (const [id, v] of Object.entries(views)) {
        if (v === undefined || same(v, lastViews[id])) continue;
        change = true;
        const s = spots.get(id); if (s) shadow = s.module.show(v) || shadow; else if (id === "buttons" || id === "switches") shadow = true;
      }
      lastViews = { ...lastViews, ...views };
      if (change) { showBoard(views); if (shadow) moved(); else request(); }
    },
    openChip(die) {
      if (!parts.chip) return Promise.resolve();
      parts.chip.lift(0.0001, die); lid.to = 1; lid.near = true; touched = false; frameAll(false);
      return new Promise((done) => { lid.done = done; request(); });
    },
    leaveChip() { lid.near = false; touched = false; frameAll(true); },
    closeChip() { lid.done?.(); lid.done = null; lid.to = 0; lid.near = false; touched = false; frameAll(false); },
    focus(id) { focused = id && spots.has(id) ? id : null; touched = false; frameAll(false); },
    at(x, y) { const p = floor(x, y); return p && { x: p.x, z: p.z }; },
    destroy() {
      alive = false; cancelAnimationFrame(frame); observer.disconnect(); controls.dispose();
      window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      dom.removeEventListener("webglcontextlost", lost);
      shot?.free(); dispose(scene); scene.environment?.dispose(); glowTex.dispose(); hidden.dispose(); renderer.dispose(); renderer.forceContextLoss(); dom.remove();   // now, not when the browser gets round to it: the next board needs the memory
    },
  };
}
