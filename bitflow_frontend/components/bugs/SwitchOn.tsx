"use client";
/**
 * components/bugs/SwitchOn.tsx — /famous-bugs/wire-telescope: switch on the box that let go of the telescope's cover (lib/bugs/switch.ts). The
 * flip-flops wake up one way or another, and the reset can't do anything about it until the crystal ticks. It all runs in the browser.
 */
import { useEffect, useId, useRef, useState } from "react";
import { KHZ, RISES, SAFE, lost, startOf, wake, type Wake } from "@/lib/bugs/switch";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright ${FOCUS}`;
const W = 640, LANE = 46, LEFT = 118, PLOT = W - LEFT - 8, LANES = ["Power", "Crystal", "ARM", "EJECT", "The cover's pyro"];
const c = (name: string, a = 1) => `rgb(var(--bf-${name}) / ${a})`;

/** The telescope: its tube, and the cover, which drifts off once it's let go. */
function Craft({ gone }: { gone: boolean }) {
  return (
    <svg viewBox="0 0 320 210" role="img" aria-label={gone ? "The telescope, with its cover drifting away and gas escaping." : "The telescope, with its cover on."} className="block h-auto w-full max-w-[320px]" fill="none" stroke={c("pale")} strokeWidth={1.5} strokeLinejoin="round">
      <g transform="rotate(-14 160 120)">
        <path d="M22 96h58v44H22zM80 104h12v28H80zM8 100v36M8 118h14M34 96v44M48 96v44M62 96v44" stroke={c("ghost")} />
        <path d="M92 84h118v68H92z" fill={c("pit")} /><path d="M112 84v68M190 84v68M210 78v80" />
        <path d="M126 108c14-12 38-12 50 0v22c-12 12-36 12-50 0z" stroke={c("info")} fill={c("info", 0.1)} /><text x={151} y={125} textAnchor="middle" stroke="none" fill={c("info")} className="font-mono text-[13px]">H₂</text>
        <g className="origin-center transition-transform duration-1000 ease-out [transform-box:fill-box] motion-reduce:transition-none" style={{ transform: gone ? "translate(66px, -34px) rotate(38deg)" : "none" }}><path d="M212 76h9v84h-9z" fill={gone ? c("danger", 0.35) : c("phosphor", 0.25)} stroke={gone ? c("danger") : c("phosphor")} /></g>
        {gone && <path d="M151 154v44M145 155l-12 38M157 155l12 38M139 155l-23 30M163 155l23 30" stroke={c("info")} strokeDasharray="2 6" strokeLinecap="round" />}
      </g>
    </svg>
  );
}

export default function SwitchOn() {
  const [rise, setRise] = useState(5), [day, setDay] = useState(true), [woke, setWoke] = useState<Wake>({ arm: true, vent: false, eject: true }), [t, setT] = useState(1), [count, setCount] = useState({ on: 0, lost: 0 });
  const id = useId(), frame = useRef(0), start = startOf(rise), span = start + Math.max(12, start * 0.6);          // milliseconds on the chart
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const press = () => {
    const w = wake(day); setWoke(w); if (day) setCount((n) => ({ on: n.on + 1, lost: n.lost + (lost(w) ? 1 : 0) }));
    cancelAnimationFrame(frame.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setT(1); return; }
    const from = performance.now(), run = (now: number) => { const f = Math.min(1, (now - from) / 1500); setT(f); if (f < 1) frame.current = requestAnimationFrame(run); };
    setT(0); frame.current = requestAnimationFrame(run);
  };
  const many = () => { cancelAnimationFrame(frame.current); let gone = 0, last = SAFE; for (let k = 0; k < 100; k++) { last = wake(true); if (lost(last)) gone++; } setDay(true); setWoke(last); setT(1); setCount((n) => ({ on: n.on + 100, lost: n.lost + gone })); };

  // Every trace is drawn whole and uncovered from the left. The flip-flops have a value once there's enough power for one.
  const x = (ms: number) => LEFT + (ms / span) * PLOT, awake = Math.max(0.4, rise * 0.55), base = (lane: number) => 34 + lane * LANE, high = (lane: number) => base(lane) - 24, fired = lost(woke), now = t * span, gone = fired && now > awake + 0.02 * span;
  const level = (lane: number, on: boolean) => (on ? `M${LEFT} ${base(lane)}H${x(awake)}V${high(lane)}H${x(start)}V${base(lane)}H${W - 8}` : `M${LEFT} ${base(lane)}H${W - 8}`);
  const ticks = Array.from({ length: 80 }, (_, k) => x(start) + k * 7).filter((p) => p < W - 12).map((p) => `H${p}V${high(1)}h3.5V${base(1)}`).join("");
  const said = now < awake ? "The power is coming up…"
    : now < start ? (fired ? "ARM and EJECT both woke up as 1. The cover's gone, and the crystal hasn't ticked once." : `The flip-flops woke up as ARM ${+woke.arm}, EJECT ${+woke.eject}. The reset is waiting for a tick.`)
    : fired ? `The first tick came after ${start} milliseconds, and the reset cleared everything. By then the cover had gone.` : `The first tick came after ${start} milliseconds, and the reset cleared everything. This time the cover stayed on.`;

  return (
    <div className="rounded-xl border border-rim bg-pit/40 p-4 sm:p-7">
      <div className="grid items-center gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div>
          <Craft gone={gone} />
          <button type="button" onClick={press} className={`mt-5 w-full rounded-md bg-phosphor px-5 py-3 text-lead font-semibold text-void transition-opacity hover:opacity-90 ${FOCUS}`}>Switch it on</button>
          <p className="mt-4 min-h-[2.5rem] text-small text-pale" aria-live="polite">{count.on ? <>After a day off, switched on <strong className="font-semibold tabular-nums text-bright">{count.on}</strong> {count.on === 1 ? "time" : "times"}. The cover went <strong className="font-semibold tabular-nums text-bright">{count.lost}</strong> {count.lost === 1 ? "time" : "times"}{count.on >= 20 && `, ${Math.round((100 * count.lost) / count.on)}% of them`}.</> : "How often do you think the cover goes?"}</p>
          <button type="button" onClick={many} className={`mt-1 ${BUTTON}`}>Switch it on 100 times</button>
        </div>
        <figure className="min-w-0">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="What happens in the first milliseconds">
            <svg viewBox={`0 0 ${W} ${LANES.length * LANE + 34}`} role="img" aria-label={`${said} The power takes ${rise} milliseconds to rise and the crystal starts after ${start}.`} className="block h-auto w-full min-w-[520px]">
              <defs><clipPath id={`${id}-t`}><rect x={LEFT} y={0} width={t * PLOT + 8} height={LANES.length * LANE + 12} /></clipPath></defs>
              {LANES.map((name, k) => <g key={name}><text x={0} y={base(k) - 6} className={`text-[13px] ${k === 4 ? "fill-bright" : "fill-ghost"}`}>{name}</text>{k === 1 && <text x={0} y={base(k) + 9} className="fill-ghost text-[11px]">ticks not to scale</text>}<line x1={LEFT} x2={W - 8} y1={base(k)} y2={base(k)} stroke={c("rim")} /></g>)}
              <rect x={x(awake)} y={4} width={Math.max(0, x(start) - x(awake))} height={LANES.length * LANE - 6} fill={c("warn", 0.09)} />
              <text x={(x(awake) + x(start)) / 2} y={LANES.length * LANE + 26} textAnchor="middle" className="fill-warn text-[13px]">no reset yet</text>
              <text x={x(start)} y={LANES.length * LANE + 26} textAnchor={x(start) > W - 150 ? "end" : "start"} dx={x(start) > W - 150 ? -4 : 46} className="fill-ghost text-[13px]">first tick: {start} ms</text>
              <g clipPath={`url(#${id}-t)`} fill="none" strokeWidth={2} stroke={c("pale")}>
                <path d={`M${LEFT} ${base(0)}L${x(Math.max(rise, 0.2))} ${high(0)}H${W - 8}`} />
                <path d={`M${LEFT} ${base(1)}${ticks}H${W - 8}`} stroke={c("info")} strokeWidth={1.5} />
                <path d={level(2, woke.arm)} stroke={woke.arm ? c("warn") : c("pale")} /><path d={level(3, woke.eject)} stroke={woke.eject ? c("warn") : c("pale")} />
                <path d={level(4, fired)} stroke={fired ? c("danger") : c("pale")} strokeWidth={fired ? 3 : 2} />
              </g>
            </svg>
          </div>
          <p className="mt-3 min-h-[3rem] max-w-[62ch] text-body text-pretty text-bright">{said}</p>
          <div className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2">
            <div className="text-small text-ghost"><label htmlFor={`${id}-rise`}>The power takes <span className="tabular-nums text-pale">{rise} ms</span> to come up</label>
              <input id={`${id}-rise`} type="range" min={0} max={RISES.length - 1} value={RISES.indexOf(rise)} onChange={(e) => { cancelAnimationFrame(frame.current); setT(1); setRise(RISES[Number(e.target.value)]); }} aria-valuetext={`${rise} milliseconds; the crystal starts after ${start}`} className={`mt-2 block h-1 w-full accent-[rgb(var(--bf-phosphor))] ${FOCUS}`} />
              <span className="mt-2 block text-pretty">The crystal&apos;s first tick then comes at {start} ms, measured on a spare from the flight. That&apos;s {(start * KHZ).toLocaleString("en-US")} ticks that never came.</span>
            </div>
            <fieldset className="text-small text-ghost"><legend>Before this, it had been off for</legend>
              <div className="mt-2 flex gap-2">{([["a day", true], ["a few seconds", false]] as const).map(([name, v]) => <button key={name} type="button" aria-pressed={day === v} onClick={() => setDay(v)} className={`rounded-md border px-3 py-1.5 text-small transition-colors ${day === v ? "border-phosphor text-bright" : "border-rim text-pale hover:border-ghost"} ${FOCUS}`}>{name}</button>)}</div>
              <span className="mt-2 block text-pretty">{day ? "Each flip-flop is as likely to wake up as a 1 as a 0." : "It wakes up the way it did last time, and that was safe. Try it as often as you like."}</span>
            </fieldset>
          </div>
        </figure>
      </div>
    </div>
  );
}
