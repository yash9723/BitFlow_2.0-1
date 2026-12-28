/**
 * lib/3d/photo.ts — draws a three.js scene as a photographer would light it: a big soft lamp, a sky that reaches into every corner, a lens with a little depth. One picture can't do that, so the
 * scene is drawn many times, each time with the lamps and the lens somewhere else, and what's shown is the mean: while nothing moves it gets better for a second, and while something moves a few
 * have to do. What shines by itself (LEDs, screens) is drawn apart from that, in one go, and added: so a blinking LED never disturbs the calm of the rest. For the Board Lab (components/lab/scene).
 */
import * as THREE from "three";

/** Something small that throws light on what's around it. */
export interface Lamp { at: THREE.Vector3; colour: THREE.Color; /** 0 to 1. */ level: number; /** How big it is, in square units of the scene. */ size: number }
export interface Photo {
  /** Draws, and says whether another picture would still make it better. */
  draw(focus: THREE.Vector3): boolean;
  /** Something other than a light has changed: begin again. */ changed(): void;
  /** Something that shines has changed. */ glow(): void;
  /** What the lamps' shadows have to cover. */ frame(at: THREE.Vector3, reach: number): void;
  size(w: number, h: number): void; free(): void;
}
const LAMPS = 8, GOOD = 96, V = "varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }";
const bits = (i: number, b: number) => { let f = 1, r = 0; for (; i; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
type Lit = THREE.MeshStandardMaterial;

export function photo(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, lamps: () => Lamp[], background: THREE.ColorRepresentation): Photo {
  const key = new THREE.DirectionalLight("#fff3e2", 0), sky = new THREE.DirectionalLight("#bcd6ff", 0), points = Array.from({ length: LAMPS }, () => new THREE.PointLight("#fff", 0, 0, 2)), middle = new THREE.Vector3(); let reach = 8;
  for (const d of [key, sky]) { d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0005; d.shadow.normalBias = 0.012; scene.add(d, d.target); } scene.add(...points);
  const target = (samples: number) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }), one = target(4), mean = target(0), shine = target(4), near = [target(0), target(0)], wide = [target(0), target(0)], quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), dark = new THREE.Color(background), black = new THREE.Color(0); quad.frustumCulled = false; flat.add(quad); mean.depthBuffer = false;
  const blend = new THREE.ShaderMaterial({ uniforms: { t: { value: one.texture }, k: { value: 1 } }, vertexShader: V, fragmentShader: "varying vec2 v; uniform sampler2D t; uniform float k; void main(){ gl_FragColor=vec4(min(texture2D(t,v).rgb,vec3(30.)),k); }", transparent: true, depthTest: false, depthWrite: false });
  const show = new THREE.ShaderMaterial({ uniforms: { b: { value: mean.texture }, g: { value: shine.texture }, n: { value: near[0].texture }, w: { value: wide[0].texture }, px: { value: new THREE.Vector2(1, 1) } }, vertexShader: V, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 v; uniform sampler2D b,g,n,w; uniform vec2 px;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); } float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 s=texture2D(g,v).rgb, c=texture2D(b,v).rgb+s+(texture2D(n,v).rgb*.7+texture2D(w,v).rgb*.9)*(1.-.92*clamp(max(s.r,max(s.g,s.b)),0.,1.)); float d=length((v-.5)*vec2(1.1,1.)); c*=1.-smoothstep(.4,1.,d)*.4; c=aces(c*1.08); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c+(h(gl_FragCoord.xy+.5)-.5)/200.,1.); }` });
  /** The lens's glare: what's very bright, blurred along one direction and then the other, on small pictures. */
  const blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, low: { value: 0 } }, vertexShader: V, depthTest: false, depthWrite: false, fragmentShader: "varying vec2 v; uniform sampler2D t; uniform vec2 d; uniform float low; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-7;i<=7;i++){ float f=exp(-float(i*i)*.055); c+=min(max(texture2D(t,v+d*float(i)).rgb-low,0.),vec3(14.))*f; w+=f; } gl_FragColor=vec4(c/w,1.); }" });
  let W = 4, H = 4, w = 0, h2 = 0, count = 0, stale = true, found = false, view = "", last = 0, many = 2, small = 1; const shining: { m: Lit; keep: number }[] = [], own: THREE.Object3D[] = [], hidden: THREE.Object3D[] = [];
  /** What shines by itself, and what only pretends to: the painted halos of LEDs, which the lens makes here. */
  const find = () => { found = true; shining.length = own.length = hidden.length = 0; const seen = new Set<THREE.Material>(); scene.traverse((o) => { if (o.userData.halo) { hidden.push(o); return; } const x = o as THREE.Mesh; if (!x.material) return; for (const m of Array.isArray(x.material) ? x.material : [x.material]) { if ((o as THREE.Sprite).isSprite || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial || (m as THREE.LineBasicMaterial).isLineBasicMaterial) { own.push(o); break; } if (!seen.has(m) && m.userData.shines) { seen.add(m); shining.push({ m: m as Lit, keep: 0 }); } } }); };
  const fit = () => { const sw = Math.max(4, Math.round(W * small)), sh = Math.max(4, Math.round(H * small)); if (sw === w && sh === h2) return; w = sw; h2 = sh; for (const t of [one, mean, shine]) t.setSize(w, h2); for (const [l, k] of [[near, 3], [wide, 12]] as const) for (const t of l) t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h2 / k))); show.uniforms.px.value.set(1 / w, 1 / h2); count = 0; stale = true; };
  const shoot = (into: THREE.WebGLRenderTarget | null, m: THREE.ShaderMaterial, clear: boolean) => { quad.material = m; renderer.setRenderTarget(into); const a = renderer.autoClear; renderer.autoClear = clear; renderer.render(flat, eye); renderer.autoClear = a; };
  const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), right = new THREE.Vector3(), up = new THREE.Vector3();

  return {
    draw(focus) {
      if (!found) find(); const now = performance.now(), gap = now - last; last = now; camera.updateMatrixWorld(); const v = [...camera.matrixWorld.elements, camera.aspect].map((x) => x.toFixed(5)).join(), moving = v !== view || count === 0; if (v !== view) { view = v; stale = true; count = 0; }
      // a graphics card that can't keep up gets fewer pixels and fewer tries while things move; standing still, all of them
      if (gap < 400) { many = gap > 24 ? Math.max(1, many - 0.34) : gap < 14 ? Math.min(4, many + 0.15) : many; if (moving) small = gap > 48 ? Math.max(0.4, small * 0.9) : gap < 22 ? Math.min(1, small * 1.04) : small; } if (!moving && small < 1) small = 1; fit();
      p0.copy(camera.position); q0.copy(camera.quaternion); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); const far = p0.distanceTo(focus), bright = scene.environmentIntensity;
      for (const o of hidden) o.visible = false;
      if (count < GOOD) {
        for (const s of shining) { s.keep = s.m.emissiveIntensity; s.m.emissiveIntensity = 0; } const shown = own.map((o) => o.visible); for (const o of own) o.visible = false; scene.background = dark; for (const p of points) p.intensity = 0;
        for (let t = moving ? Math.max(1, Math.round(many / 2)) : Math.max(1, Math.floor(many)); t > 0 && count < GOOD; t--) {
          const i = count, a = bits(i + 1, 2) * 6.2832, r = Math.sqrt(bits(i + 1, 3)) * 0.2, z = i ? 0.06 + 0.92 * bits(i, 2) : 0.96, sa = bits(i + 1, 3) * 6.2832, sr = Math.sqrt(1 - z * z), e = i * 2.39996, lens = i ? Math.sqrt(bits(i, 5)) * far * 0.0034 : 0;
          key.position.set(-0.55 + Math.cos(a) * r, 1.05, -0.42 + Math.sin(a) * r).multiplyScalar(18).add(middle); key.intensity = 2.3; sky.position.set(Math.cos(sa) * sr, z, Math.sin(sa) * sr).multiplyScalar(18).add(middle); sky.intensity = i ? 2.3 * z : 1.15;
          camera.setViewOffset(w, h2, i ? bits(i, 2) - 0.5 : 0, i ? bits(i, 3) - 0.5 : 0, w, h2); if (lens) { camera.position.copy(p0).addScaledVector(right, Math.cos(e) * lens).addScaledVector(up, Math.sin(e) * lens); camera.up.copy(up); camera.lookAt(focus); camera.up.set(0, 1, 0); }   // its own up: seen from straight above, the world's would spin it
          renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(one); renderer.render(scene, camera); blend.uniforms.k.value = 1 / (count + 1); shoot(mean, blend, false); count++; camera.position.copy(p0); camera.quaternion.copy(q0);
        }
        camera.clearViewOffset(); camera.updateMatrixWorld(); key.intensity = sky.intensity = 0; for (const s of shining) s.m.emissiveIntensity = s.keep; own.forEach((o, i) => { o.visible = shown[i]; });
      }
      if (stale) { stale = false; const on = lamps().filter((l) => l.level > 0.01).sort((a, b) => b.level * b.size - a.level * a.size).slice(0, LAMPS); points.forEach((p, i) => { const l = on[i]; p.intensity = l ? l.level * l.size * 120 : 0; if (l) { p.color.copy(l.colour); p.position.copy(l.at); } }); scene.environmentIntensity = 0; scene.background = black; renderer.setRenderTarget(shine); renderer.render(scene, camera); for (const [l, from, low] of [[near, shine, 0.35], [wide, near[0], 0.02]] as const) for (const [to, t, x, y, cut] of [[l[1], from, 1, 0, low], [l[0], l[1], 0, 1, 0]] as const) { blur.uniforms.t.value = t.texture; blur.uniforms.d.value.set(x / to.width, y / to.height); blur.uniforms.low.value = cut; shoot(to, blur, true); } scene.environmentIntensity = bright; for (const p of points) p.intensity = 0; }
      for (const o of hidden) o.visible = true; scene.background = dark; shoot(null, show, true); return count < GOOD;
    },
    changed() { found = false; count = 0; stale = true; }, glow() { stale = true; },
    frame(at, r) { middle.copy(at); reach = r; for (const d of [key, sky]) { d.target.position.copy(middle); const c = d.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 40; c.updateProjectionMatrix(); } count = 0; },
    size(a, b) { W = a; H = b; fit(); }, free() { for (const t of [one, mean, shine, ...near, ...wide]) t.dispose(); blend.dispose(); blur.dispose(); show.dispose(); quad.geometry.dispose(); for (const d of [key, sky]) d.dispose(); },
  };
}
