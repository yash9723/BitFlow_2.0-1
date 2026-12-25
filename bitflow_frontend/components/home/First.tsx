"use client";
/**
 * components/home/First.tsx — the landing page's first screen: the picture the line paints, and on it, stepping down into the page,
 * the headline, the line and the way in. Everything readable stands on solid black, so it reads the same whatever the line draws.
 * LineBar is the same line again, in a bar that stays at the top for the rest of the page.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import LineBox from "@/components/home/LineBox";
import Painter from "@/components/home/Painter";
import { useLine } from "@/components/home/line";
import { moduleOf } from "@/lib/home/line";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

/** How many gates are painting, and the way to stop them. */
function Working() {
  const { onPicture, playing, setPlaying } = useLine(), [gates, setGates] = useState<number | null>(null);
  useEffect(() => onPicture((p) => setGates(p.gates)), [onPicture]);
  return (
    <div className="absolute right-0 top-0 flex items-center gap-4 bg-void py-2.5 pl-5 pr-6 text-small text-pale">
      <span><span data-testid="gates" className="inline-block min-w-[3ch] text-right font-mono tabular-nums text-bright">{gates ?? "…"}</span> gates, one pixel per clock tick</span>
      <button type="button" onClick={() => setPlaying(!playing)} className={`rounded border border-rim px-2.5 py-1 text-pale transition-colors hover:border-ghost hover:text-bright ${FOCUS}`}>{playing ? "Pause" : "Play"}</button>
    </div>
  );
}

export function First() {
  const { line } = useLine(), [whole, setWhole] = useState(false);
  return (
    <section data-theme="dark" className="relative isolate flex min-h-[calc(100svh-73px)] flex-col justify-end bg-void text-bright">
      <div className="absolute inset-0 -z-10"><Painter /></div>
      <Working />
      <div className="mt-[34svh] flex flex-col items-start sm:mt-[30svh] lg:mt-24">
        {/* Never wrapped: until the pixel font is here its stand-in is wider, and a wrapped line would push everything down. */}
        <h1 className="font-pixel text-pixel-3 sm:text-pixel-4 lg:text-pixel-6">
          <span className="block w-fit whitespace-nowrap bg-void pl-6 pr-7 pt-5 md:pl-10 lg:pr-9">Learn Verilog</span>
          <span className="block w-fit whitespace-nowrap bg-void pl-6 pr-7 pt-2 md:pl-10 lg:pr-9">by building<span className="hidden sm:inline"> hardware.</span></span>
          <span className="block w-fit whitespace-nowrap bg-void pl-6 pr-7 pt-2 sm:hidden">hardware.</span>
        </h1>
        <div className="w-full bg-void px-6 pb-7 pt-6 sm:w-fit sm:pt-8 sm:pr-12 md:pl-10">
          <LineBox id="line" />
        </div>
        <div className="w-full bg-void px-6 pb-9 md:px-10">
          <div className="flex flex-col-reverse gap-x-14 gap-y-6 sm:flex-col lg:flex-row lg:items-center">
            {/* In pixels: a width in letters changes when the font arrives, and the wrapping with it. */}
            <p className="max-w-[560px] text-body text-pretty text-pale">
              BitFlow is an online Verilog and SystemVerilog simulator and learning platform for RTL design, verification and digital
              electronics. That line runs in your browser as logic gates, and they&apos;re painting this.{" "}
              <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className={`text-pale underline decoration-rim underline-offset-4 hover:text-bright hover:decoration-phosphor ${FOCUS}`}>{whole ? "Hide the file" : "See the whole file"}</button>
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/login?mode=register" className={`inline-block rounded-md bg-phosphor px-6 py-3 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow ${FOCUS}`}>Create a free account</Link>
              <Link href={`/lab/bench?line=${encodeURIComponent(line)}`} className={`text-body text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`}>Open it on the Bench without one</Link>
            </div>
          </div>
          {whole && <pre className="mt-6 overflow-x-auto rounded-md border border-rim bg-pit p-5 font-mono text-small leading-[1.7] text-pale">{moduleOf(line)}</pre>}
        </div>
      </div>
    </section>
  );
}

export function LineBar() {
  return (
    <div data-theme="dark" className="sticky top-0 z-30 border-y border-rim bg-void text-bright">
      <div className="mx-auto flex max-w-[1200px] items-center gap-6 px-6 py-3 md:px-10">
        <div className="min-w-0 flex-1"><LineBox id="line-bar" small /></div>
        <div className="hidden h-[54px] w-[96px] shrink-0 overflow-hidden rounded sm:block"><Painter again /></div>
      </div>
    </div>
  );
}
