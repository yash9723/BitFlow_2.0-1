/** lib/reveal/record.ts — a film (lib/reveal/draw.ts) to a video file, by the browser's own recorder, in real time. */
import type { Film } from "./draw";

const KINDS: [mime: string, ext: string][] = [["video/mp4;codecs=avc1.640028", "mp4"], ["video/mp4", "mp4"], ["video/webm;codecs=vp9", "webm"], ["video/webm", "webm"]];
/** What this browser can save: MP4 where it can, or null. */
export const videoKind = () => (typeof MediaRecorder === "undefined" || !("captureStream" in HTMLCanvasElement.prototype) ? null : KINDS.find(([m]) => MediaRecorder.isTypeSupported(m)) ?? null);

/** The first recording in a page loses its first seconds while the browser's encoder starts (2.8 s measured for MP4): spend that on one nobody keeps. */
function warmUp(canvas: HTMLCanvasElement, options: MediaRecorderOptions): Promise<void> {
  return new Promise((done) => {
    const stream = canvas.captureStream(30), rec = new MediaRecorder(stream, options), ctx = canvas.getContext("2d")!;
    let n = 0;
    // a stream only has frames while its canvas changes, so one pixel does
    const paint = setInterval(() => { ctx.fillStyle = n++ % 2 ? "#05080b" : "#05080c"; ctx.fillRect(0, 0, 1, 1); }, 30);
    const end = () => { clearInterval(paint); clearTimeout(late); if (rec.state !== "inactive") rec.stop(); stream.getTracks().forEach((t) => t.stop()); done(); }, late = setTimeout(end, 6000);
    rec.ondataavailable = (e) => { if (e.data.size > 2000) end(); }; rec.onerror = end;
    rec.start(200);
  });
}

/** Plays the film once on `canvas` while recording it. A hidden tab isn't drawn, so leaving it stops the recording. */
export async function record(canvas: HTMLCanvasElement, film: Film, onTime: (t: number) => void, signal: AbortSignal): Promise<{ blob: Blob; ext: string }> {
  const kind = videoKind(), ctx = canvas.getContext("2d");
  if (!kind || !ctx) throw new Error("This browser can't save video. Chrome, Edge, Firefox and Safari can.");
  const options = { mimeType: kind[0], videoBitsPerSecond: 10_000_000 };
  film.draw(ctx, 0);
  await warmUp(canvas, options);
  if (signal.aborted) throw new DOMException("Stopped", "AbortError");
  return new Promise((resolve, reject) => {
    const rec = new MediaRecorder(canvas.captureStream(30), options), parts: Blob[] = [];
    let failed: Error | null = null, raf = 0;
    const stop = (e: Error | null) => { failed ??= e; cancelAnimationFrame(raf); if (rec.state !== "inactive") rec.stop(); };
    const hidden = () => { if (document.hidden) stop(new Error("The recording stopped because the tab was hidden. Keep it in view for the twenty seconds.")); };
    const quit = () => stop(new DOMException("Stopped", "AbortError"));
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onerror = () => stop(new Error("The browser stopped the recording."));
    rec.onstop = () => { document.removeEventListener("visibilitychange", hidden); signal.removeEventListener("abort", quit); if (failed) reject(failed); else resolve({ blob: new Blob(parts, { type: kind[0].split(";")[0] }), ext: kind[1] }); };
    document.addEventListener("visibilitychange", hidden); signal.addEventListener("abort", quit);
    rec.start(1000);
    const t0 = performance.now(), tick = () => { const t = (performance.now() - t0) / 1000; film.draw(ctx, Math.min(t, film.seconds)); onTime(t); if (t < film.seconds + 0.2) raf = requestAnimationFrame(tick); else stop(null); };
    raf = requestAnimationFrame(tick);
  });
}
