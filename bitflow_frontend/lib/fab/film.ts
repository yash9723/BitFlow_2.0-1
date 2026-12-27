/** lib/fab/film.ts — a slice of a chip being made, as a film (lib/reveal/record.ts saves it): slower for the transistors, quicker for the metals, which all go alike. */
import { H, W, type Film } from "@/lib/reveal/draw";
import { STAGE, drawSlice, viewFor, type Box, type Frame } from "./draw";
import { RECIPE } from "./recipe";
import type { Pose, Scene } from "./scene";

const SLOW = { transistors: 0.55, contacts: 0.42, wiring: 0.19, finish: 1.6 }, BOX: Box = { x: 0, y: 0, w: W, h: H - 96 }, soft = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** `frames`: the bare wafer, then one for every step. */
export function fabFilm({ frames, wide, mid, name, fonts }: { frames: Frame[]; wide: number; mid: number; name: string; fonts: { sans: string; mono: string } }): Film {
  const starts: number[] = []; let t0 = 0.7; for (const s of RECIPE) { starts.push(t0); t0 += SLOW[s.part]; } const seconds = t0 + 1.2;
  return { seconds, list: [], draw(g, t) {
    let n = 0; while (n < RECIPE.length && t >= starts[n]) n++; const at = n ? starts[n - 1] : 0, k = soft((t - at) / 0.4), a = viewFor(frames[Math.max(0, n - 1)].top, wide, BOX, mid), b = viewFor(frames[n].top, wide, BOX, mid), v = { mid: a.mid + (b.mid - a.mid) * k, wide: a.wide + (b.wide - a.wide) * k, low: a.low + (b.low - a.low) * k };
    g.fillStyle = STAGE; g.fillRect(0, 0, W, H); drawSlice(g, frames[Math.max(0, n - 1)], v, BOX); const f = soft((t - at) / 0.16); if (f > 0) { g.save(); g.globalAlpha = f; g.fillStyle = STAGE; g.fillRect(0, 0, W, BOX.h); g.restore(); drawSlice(g, frames[n], v, BOX, f); }
    const s = RECIPE[n - 1]; g.textBaseline = "alphabetic"; g.font = `600 26px ${fonts.sans}`; g.fillStyle = "#e8eaf6"; g.fillText(s ? s.title : "A bare silicon wafer", 36, H - 48); g.font = `17px ${fonts.sans}`; g.fillStyle = "#959ab0"; g.fillText(`A slice of ${name}, step ${n} of ${RECIPE.length}`, 36, H - 20);
    g.textAlign = "right"; g.fillStyle = "#00e87a"; g.font = `18px ${fonts.sans}`; g.fillText("bitflowvlsi.com/fab", W - 36, H - 20); g.textAlign = "left";
  } };
}

const PACE = { transistors: 0.62, contacts: 0.5, wiring: 0.24, finish: 0.9 };
/** The same with light and depth (lib/fab/scene.ts): `canvas` is the scene's own, `pose` where the camera is after a step. */
export function fabFilm3({ scene, canvas, pose, len, name, cut, fonts }: { scene: Scene; canvas: HTMLCanvasElement; pose: (n: number) => Pose; len: number; name: string; cut: { axis: "h" | "v"; at: number }; fonts: { sans: string } }): Film {
  const starts: number[] = []; let t0 = 0.9; for (const s of RECIPE) { starts.push(t0); t0 += PACE[s.part]; } const seconds = t0 + 4, h = H - 84; let at: Pose | null = null, last = 0, best = 3, rest: Pose | null = null; scene.size(W, h);
  return { seconds, list: [], draw(g, t) {
    let n = 0; while (n < RECIPE.length && t >= starts[n]) n++; const k = n ? soft((t - starts[n - 1]) / Math.min(0.42, PACE[RECIPE[n - 1].part] * 0.92)) : 1, to = pose(n), dt = Math.max(0, Math.min(0.1, t - last)); last = t; to.az += -9 + 20 * Math.min(1, t / t0);
    const e = 1 - Math.exp(-dt * 3); at = at && t ? { az: at.az + (to.az - at.az) * e, el: at.el + (to.el - at.el) * e, wide: at.wide + (to.wide - at.wide) * e, at: at.at.map((v, i) => v + (to.at[i] - v) * e) as Pose["at"] } : to;
    // once it's finished the camera stands still, and the picture settles
    if (t < t0 + 1) rest = null; else at = rest ??= at; const began = performance.now(); scene.draw({ step: n, sweep: k < 1 ? k * len : undefined, cut, pose: at, clear: true }, !!rest, best); g.fillStyle = STAGE; g.fillRect(0, 0, W, H); g.drawImage(canvas, 0, 0, W, h); const ms = performance.now() - began; best = ms > 26 ? Math.max(1, best - 1) : ms < 12 ? Math.min(6, best + 1) : best;
    const s = RECIPE[n - 1]; g.textBaseline = "alphabetic"; g.font = `600 26px ${fonts.sans}`; g.fillStyle = "#e8eaf6"; g.fillText(s ? s.title : "A bare silicon wafer", 36, H - 44); g.font = `17px ${fonts.sans}`; g.fillStyle = "#959ab0"; g.fillText(`A piece of ${name}, step ${n} of ${RECIPE.length}`, 36, H - 18);
    g.textAlign = "right"; g.fillStyle = "#00e87a"; g.font = `18px ${fonts.sans}`; g.fillText("bitflowvlsi.com/fab", W - 36, H - 18); g.textAlign = "left"; g.fillStyle = "#1a2229"; g.fillRect(0, H - 4, W, 4); g.fillStyle = "#00e87a"; g.fillRect(0, H - 4, W * Math.min(1, t / t0), 4);
  } };
}
