"use client";
/** components/lab/PartControls.tsx — the bench's parts as plain controls, for the keyboard, screen readers and no WebGL: keypad, knob, sound, robot. */
import { useState } from "react";
import type { Placed } from "@/lib/lab/layout";
import { KEY_FACES } from "@/lib/lab/peripherals";

const btn = "px-3 py-1.5 rounded border font-mono text-[11px]", head = "font-mono text-[11px] uppercase tracking-widest text-dim";

function KeypadKeys({ send }: { send: (m: unknown) => void }) {
  const [down, setDown] = useState<boolean[]>(Array(16).fill(false));
  const key = (k: number, d: boolean) => { if (down[k] === d) return; setDown((v) => v.map((x, i) => (i === k ? d : x))); send({ key: k, down: d }); };
  return (
    <div className="grid grid-cols-4 gap-1 max-w-[220px]" role="group" aria-label="Keypad">
      {KEY_FACES.map((f, k) => (
        <button key={k} aria-pressed={down[k]} onPointerDown={() => key(k, true)} onPointerUp={() => key(k, false)} onPointerLeave={() => key(k, false)}
                onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); key(k, true); } }} onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") key(k, false); }} onBlur={() => key(k, false)}
                className={`h-8 rounded border font-mono text-[11px] select-none ${down[k] ? "border-phosphor/60 text-phosphor bg-phosphor/10" : "border-rim text-pale"}`}>{f}</button>
      ))}
    </div>
  );
}
function KnobSlider({ send }: { send: (m: unknown) => void }) {
  const [v, setV] = useState(0);
  return <label className="flex items-center gap-3 font-mono text-[11px] text-ghost">Knob <input type="range" min={0} max={255} value={v} onChange={(e) => { setV(+e.target.value); send(+e.target.value); }} className="w-40 accent-phosphor" /> <output className="w-8 text-pale">{v}</output></label>;
}

export default function PartControls({ parts, send, sound, focus, focused, screenNote, home }: {
  parts: Placed[]; send: (part: string, message: unknown) => void; sound: { on: boolean; toggle: () => void };
  focus: (id: string | null) => void; focused: string | null; screenNote: string | null;
  /** Where "back at the start" is for the robot, when it isn't on the line. */
  home?: { x: number; y: number; a: number };
}) {
  const has = (k: string) => parts.find((p) => p.kind === k), screen = has("screen"), robot = has("robot"), keypad = has("keypad"), knob = has("knob");
  if (!screen && !robot && !keypad && !knob && !has("buzzer") && !has("speaker")) return null;
  return (
    <div className="relative space-y-3 px-3 py-2 border-t border-rim">{/* relative: the hidden heading would otherwise stretch the page */}
      <h2 className="sr-only">Parts</h2>
      <div className="flex flex-wrap items-center gap-2">
        {(has("buzzer") || has("speaker")) && <button onClick={sound.toggle} aria-pressed={sound.on} className={`${btn} ${sound.on ? "border-warn/60 text-warn" : "border-rim text-ghost"}`}>{sound.on ? "Sound on (click to mute)" : "Turn sound on"}</button>}
        {(screen ?? robot) && (() => { const p = (screen ?? robot)!; return <button onClick={() => focus(focused === p.id ? null : p.id)} aria-pressed={focused === p.id} className={`${btn} border-rim text-ghost hover:text-pale`}>{focused === p.id ? "Show the whole bench" : `Look at the ${p.kind}`}</button>; })()}
        {robot && <button onClick={() => send(robot.id, home ?? { reset: true })} className={`${btn} border-rim text-ghost hover:text-pale`}>Put the robot back at the start</button>}
      </div>
      {screenNote && <p className="font-mono text-[11px] text-warn">{screenNote}</p>}
      {knob && <KnobSlider send={(m) => send(knob.id, m)} />}
      {keypad && <div className="space-y-1"><h3 className={head}>Keypad (hold a key)</h3><KeypadKeys send={(m) => send(keypad.id, m)} /></div>}
    </div>
  );
}
