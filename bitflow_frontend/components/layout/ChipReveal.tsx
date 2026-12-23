"use client";
/** components/layout/ChipReveal.tsx — "Make a video": a finished layout as a twenty-second film (lib/reveal), played once and saved as a file. */
import { useEffect, useRef, useState } from "react";
import { loadGds } from "@/lib/gds/load";
import { H, W, makeFilm, type Film } from "@/lib/reveal/draw";
import { record, videoKind } from "@/lib/reveal/record";
import type { ParsedVcd } from "@/lib/vcd-parser";

export default function ChipReveal({ url, name, code, wave, facts }: { /** The GDS. */ url: string; name: string; code: string; wave: ParsedVcd | null; facts: { area: number | null; slack: number | null; periodNs: number | null } }) {
  const canvas = useRef<HTMLCanvasElement>(null), stop = useRef<AbortController | null>(null), film = useRef<Film | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "recording" | "done">("idle"), [t, setT] = useState(0), [error, setError] = useState<string | null>(null), [file, setFile] = useState<{ url: string; ext: string; mb: string } | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const make = async () => {
    const ac = new AbortController(); stop.current?.abort(); stop.current = ac;
    setError(null); setFile(null); setT(0); setState("loading");
    try {
      if (!videoKind()) throw new Error("This browser can't save video. Chrome, Edge, Firefox and Safari can.");
      const css = getComputedStyle(document.body);
      await document.fonts?.ready;
      const { gds } = await loadGds(url, ac.signal);
      film.current = makeFilm({ name, code, gds, wave, facts, fonts: { sans: css.getPropertyValue("--font-inter").trim() || "Inter", mono: css.fontFamily } });
      setState("recording");
      const { blob, ext } = await record(canvas.current!, film.current, setT, ac.signal);
      setFile({ url: URL.createObjectURL(blob), ext, mb: (blob.size / 1e6).toFixed(1) }); setState("done");
    } catch (e) {
      if (ac.signal.aborted) return;
      setState("idle"); setError(e instanceof Error ? e.message : String(e));
    }
  };
  const total = film.current?.seconds ?? 20, busy = state === "loading" || state === "recording", btn = "rounded-lg border border-phosphor/50 px-3 py-1.5 font-mono text-[11px] text-phosphor hover:bg-phosphor/10 disabled:opacity-50";

  return (
    <section aria-label="Chip Reveal video" className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={make} disabled={busy} className={btn}>{state === "loading" ? "Getting ready…" : state === "recording" ? "Recording…" : file ? "Make it again" : "Make a video of this chip"}</button>
        {state === "recording" && <button type="button" onClick={() => { stop.current?.abort(); setState("idle"); }} className="font-mono text-[11px] text-ghost underline hover:text-bright">Stop</button>}
        {state === "idle" && !error && <p className="font-mono text-[11px] text-ghost">About twenty seconds, from your code to the finished layout{wave ? " and your last run" : ""}. It&apos;s made in your browser and saved to your computer.</p>}
        {file && <a href={file.url} download={`${name}-chip.${file.ext}`} className="font-mono text-[11px] text-bright underline">Download the video ({file.ext.toUpperCase()}, {file.mb} MB)</a>}
      </div>
      {error && <p role="alert" className="font-mono text-[11px] text-danger">{error}</p>}
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Video of ${name}: its code, its cells, the placed layout and the metal layers`} className={`${state === "recording" ? "block" : "hidden"} aspect-video w-full max-w-2xl rounded border border-rim`} />
      {state === "recording" && <progress aria-label="Recording" value={Math.min(t, total)} max={total} className="block h-1 w-full max-w-2xl accent-[rgb(var(--bf-phosphor))]" />}
      {file && <video src={file.url} controls playsInline className="block aspect-video w-full max-w-2xl rounded border border-rim" />}
      <p role="status" className="sr-only">{state === "recording" ? "Recording the video. Keep this tab in view." : state === "done" ? "The video is ready to download." : ""}</p>
    </section>
  );
}
