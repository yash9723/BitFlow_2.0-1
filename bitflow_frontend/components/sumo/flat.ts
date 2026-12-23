/** components/sumo/flat.ts — the ring from above on a plain canvas, for browsers without WebGL. The same moments as ring3d.ts. */
import { RIM, RING, ROBOT, type Moment } from "@/lib/sumo/ring";
import type { Film, Show } from "./ring3d";

export function makeFlat(host: HTMLElement): Show {
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!; canvas.setAttribute("aria-hidden", "true"); Object.assign(canvas.style, { display: "block", width: "100%", height: "100%" }); host.appendChild(canvas);
  let colour: [string, string] = ["#2bff88", "#ff7a3c"], shown: [Film, number] | null = null;
  const draw = () => {
    if (!shown) return;
    const [film, tick] = shown, dpr = Math.min(2, window.devicePixelRatio || 1), w = host.clientWidth, h = host.clientHeight; canvas.width = w * dpr; canvas.height = h * dpr;
    const s = (Math.min(w, h) / 2 - 10) / RING, disc = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
    g.setTransform(dpr * s, 0, 0, dpr * s, (w / 2) * dpr, (h / 2) * dpr); disc(RING, "#f3f1ea"); disc(RING - RIM, "#23211f");
    const pair = film.frames[Math.min(film.frames.length - 1, Math.floor(tick))], ended = tick >= film.frames.length - 1;
    pair.forEach((m: Moment, n) => {
      g.save(); g.translate(m.x, -m.y); g.rotate(-m.a); g.globalAlpha = ended && film.out[n] ? 0.45 : 1; disc(ROBOT, colour[n]);
      g.strokeStyle = "#cfd4d9"; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, ROBOT - 4, -0.85, 0.85); g.stroke();
      [[0.72, m.senses.left], [0, m.senses.ahead], [-0.72, m.senses.right]].forEach(([a, v]) => { g.fillStyle = v ? "#ffffff" : "#15181b"; g.beginPath(); g.arc(Math.cos(a) * 30, -Math.sin(a) * 30, 6, 0, 7); g.fill(); });
      g.fillStyle = "#0c0e10"; g.fillRect(-24, -12, 24, 24); g.restore();
    });
  };
  const ro = new ResizeObserver(draw); ro.observe(host);
  return { at(f, t) { shown = [f, t]; draw(); }, colours(a, b) { colour = [a, b]; draw(); }, destroy() { ro.disconnect(); canvas.remove(); } };
}
