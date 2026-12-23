"use client";
/** hooks/useBenchSound.ts — what the bench's buzzer and speaker sound like. Off until the person turns it on (browsers need a click first). */
import { useCallback, useEffect, useRef, useState } from "react";

const LAG = 0.09;   // seconds of sound kept ready, so a late picture doesn't click
export function useBenchSound() {
  const audio = useRef<{ ctx: AudioContext; osc: OscillatorNode; tone: GainNode; out: AudioNode } | null>(null);
  const [on, setOn] = useState(false);
  const live = useRef(false), due = useRef(0);
  useEffect(() => () => { void audio.current?.ctx.close(); }, []);

  const toggle = useCallback(() => {
    if (!audio.current) {
      const ctx = new AudioContext(), osc = ctx.createOscillator(), tone = ctx.createGain(), low = ctx.createBiquadFilter(), out = ctx.createGain();
      osc.type = "square"; tone.gain.value = 0; osc.connect(tone).connect(ctx.destination); osc.start();
      low.type = "highpass"; low.frequency.value = 25;         // a wire sits between 0 and 1: take the middle away, as a speaker's capacitor does
      out.gain.value = 0.16; low.connect(out).connect(ctx.destination);
      audio.current = { ctx, osc, tone, out: low };
    }
    live.current = !live.current;
    setOn(live.current);
    if (live.current) void audio.current.ctx.resume(); else audio.current.tone.gain.setTargetAtTime(0, audio.current.ctx.currentTime, 0.01);
  }, []);

  /** The engine's views, as they come. */
  const play = useCallback((views: Record<string, unknown>) => {
    const a = audio.current;
    if (!a || !live.current) return;
    const now = a.ctx.currentTime;
    for (const [id, v] of Object.entries(views)) {
      if (id.startsWith("buzzer")) { const hz = v as number; a.tone.gain.setTargetAtTime(hz > 20 ? 0.04 : 0, now, 0.01); if (hz > 20) a.osc.frequency.setTargetAtTime(Math.min(hz, 20000), now, 0.01); }
      if (!id.startsWith("speaker")) continue;
      const { rate, samples } = v as { rate: number; samples: Float32Array };
      if (!samples?.length || rate < 3000) continue;           // an AudioBuffer can't be slower than that
      const buffer = a.ctx.createBuffer(1, samples.length, rate), src = a.ctx.createBufferSource();
      buffer.getChannelData(0).set(samples);
      src.buffer = buffer; src.connect(a.out);
      if (due.current < now + 0.01 || due.current > now + LAG * 3) due.current = now + LAG;
      src.start(due.current); due.current += buffer.duration;
    }
  }, []);
  const quiet = useCallback(() => { const a = audio.current; a?.tone.gain.setTargetAtTime(0, a.ctx.currentTime, 0.01); }, []);
  return { on, toggle, play, quiet };
}
