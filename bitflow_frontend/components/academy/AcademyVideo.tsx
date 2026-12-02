"use client";
/**
 * components/academy/AcademyVideo.tsx — one of the Academy's short explainer videos (lib/academy/videos.ts), in the
 * same card as the chapter animations. Nothing downloads until it's played (preload="none" and a poster); captions
 * are on by default, built from the same cues as the transcript underneath.
 */
import { useEffect, useState } from "react";
import { AnimCard, btn } from "@/components/academy/anim/Player";
import { posterSrc, videoById, videoSrc, vttOf } from "@/lib/academy/videos";

export default function AcademyVideo({ id }: { id: string }) {
  const v = videoById(id);
  const [track, setTrack] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!v) return;
    const url = URL.createObjectURL(new Blob([vttOf(v)], { type: "text/vtt" }));
    setTrack(url);
    return () => URL.revokeObjectURL(url);
  }, [v]);
  if (!v) return null;
  return (
    <AnimCard title={v.title} hint={`A ${Math.round(v.seconds)}-second walkthrough. Captions are on; the transcript is below.`}>
      <video controls preload="none" playsInline poster={posterSrc(id)} className="w-full rounded-lg border border-rim/60 bg-void aspect-video"
             aria-label={`Video: ${v.title}`}>
        <source src={videoSrc(id)} type="video/mp4" />
        {track && <track kind="captions" srcLang="en" label="English" src={track} default />}
      </video>
      <div>
        <button type="button" className={btn} aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Hide the transcript" : "Show the transcript"}</button>
        {open && <p className="mt-2 text-[14px] leading-relaxed text-pale">{v.cues.map((c) => c.text).join(" ")}</p>}
      </div>
    </AnimCard>
  );
}
