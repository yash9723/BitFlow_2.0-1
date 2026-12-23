/** lib/3d/studio.ts — the photo studio that shiny things reflect: the league crests (lib/3d/crest.ts) and the Board Lab. */
import * as THREE from "three";

/** The room the metal reflects: long softboxes around a dark studio, mostly behind the viewer, where the face looks. */
export function studio(renderer: THREE.WebGLRenderer, table = false): THREE.Texture {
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
  if (table) { panel(22, 9, 0, 9, -9, 1, 0xeaf3ff); panel(16, 10, 0, 12, 1, 0.7); }   // things lying flat, seen from above, reflect what hangs over them
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(room, 0.015).texture;
  room.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
  gen.dispose();
  return tex;
}
