"use client";
/**
 * components/core/CoreLab.tsx — /core: play four programs on a RISC-V CPU, and swap your own hardware into it.
 *
 * The computer runs in lib/core/worker.ts. The learner's accepted Verilog for the RISC-V steps (GET /api/core/parts) is
 * synthesised here in the browser (lib/synth/client.ts) into the netlists the worker runs; they're kept in the browser's
 * cache, so the next visit starts on their hardware at once. Guests, and anyone without parts, play on the software CPU.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Die from "@/components/core/Die";
import Screen, { type ScreenHandle } from "@/components/core/Screen";
import { BUTTON, CPU_SLUG, PARTS, type Fault } from "@/lib/core/machine";
import { PROGRAMS } from "@/lib/core/programs";
import type { FromWorker, Hardware, Inside, ToWorker } from "@/lib/core/worker";
import type { BoardNetlist } from "@/lib/gate-sim";
import { ABI } from "@/lib/riscv/asm";
import { synthesizeDesign, synthToolsLoaded } from "@/lib/synth/client";

const KEYS: Record<string, number> = {
  ArrowUp: BUTTON.up, ArrowDown: BUTTON.down, ArrowLeft: BUTTON.left, ArrowRight: BUTTON.right,
  w: BUTTON.up, s: BUTTON.down, a: BUTTON.left, d: BUTTON.right, " ": BUTTON.a, Enter: BUTTON.a,
};
const SLUG: Record<Hardware, string> = { ...(Object.fromEntries(PARTS.map((p) => [p.name, p.slug])) as Record<Hardware, string>), cpu: CPU_SLUG };
const LABEL: Record<Hardware, string> = { alu: "ALU", regfile: "register file", immgen: "immediate generator", branch: "branch unit", cpu: "CPU" };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const round = (n: number) => (n < 1000 ? fmt(n) : fmt(Number(n.toPrecision(2))));
const show = (n: number) => (n > 0x7fffffff ? `${n | 0}` : String(n));

/** What went wrong, in a sentence. */
function explain({ part, what, got, want }: Fault): string {
  switch (part) {
    case "alu": return `Your ALU says ${what} is ${show(got)}. It's ${show(want)}.`;
    case "branch": return `Your branch unit says ${what} is ${got ? "true" : "false"}. It's ${want ? "true" : "false"}.`;
    case "regfile": return `Your register file gave ${show(got)} for ${what}. It should hold ${show(want)}.`;
    case "immgen": return `Your immediate generator read ${what} as ${show(got)}. It's ${show(want)}.`;
    case "cpu": return `Your CPU got ${what} wrong: ${show(got)} instead of ${show(want)}.`;
  }
}

const counted = new Set<string>();
/** A daily anonymous count, once a visit (app/api/core/event). */
function count(name: "core-play" | "core-own-part" | "core-own-cpu") {
  if (counted.has(name)) return;
  counted.add(name);
  navigator.sendBeacon?.(`/api/core/event?name=${name}`);
}

/** Netlists kept by the code they came from, so a changed solution is synthesised again. */
async function cacheKey(code: string): Promise<string | null> {
  if (!("caches" in window) || !crypto.subtle) return null;
  const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return `/core-netlist/${[...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
const CACHE = "bitflow-core-1";
async function cached(code: string): Promise<BoardNetlist | null> {
  try { const key = await cacheKey(code); return key ? (await (await caches.open(CACHE)).match(key))?.json() ?? null : null; } catch { return null; }
}
async function keep(code: string, net: BoardNetlist) {
  try { const key = await cacheKey(code); if (key) await (await caches.open(CACHE)).put(key, new Response(JSON.stringify(net))); } catch { /* full or off: build it again next time */ }
}

export default function CoreLab() {
  const worker = useRef<Worker | null>(null), screen = useRef<ScreenHandle>(null), glow = useRef<Partial<Record<Hardware, HTMLElement | null>>>({});
  const region = useRef<HTMLDivElement>(null), lineEl = useRef<HTMLLIElement>(null);
  const [id, setId] = useState(PROGRAMS[0].id);
  const program = PROGRAMS.find((p) => p.id === id)!, colours = useRef(program.colours);
  const [stats, setStats] = useState({ score: 0, fps: 20, hz: 0, need: 0, auto: true, slow: false });
  const [running, setRunning] = useState(true);
  const [inside, setInside] = useState<Inside | null>(null);
  const [mine, setMine] = useState<{ signedIn: boolean; code: Record<string, string> } | null>(null);
  const [nets, setNets] = useState<Partial<Record<Hardware, BoardNetlist>>>({});
  const [using, setUsing] = useState<Hardware[]>([]);
  const [building, setBuilding] = useState<Hardware | null>(null);
  const [broken, setBroken] = useState<Hardware | null>(null);
  const [fault, setFault] = useState<{ fault: Fault; text: string; line: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const held = useRef(0);
  const send = useCallback((m: ToWorker) => worker.current?.postMessage(m), []);

  useEffect(() => {
    const w = new Worker(new URL("../../lib/core/worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
      if (m.t === "frame") {
        screen.current?.draw(m.screen, colours.current);
        for (const [part, el] of Object.entries(glow.current)) if (el) el.style.opacity = String((part === "cpu" ? 0 : m.busy[part as Hardware] ?? 0) * 0.1);
        // React only hears about it when something it shows has changed.
        setStats((s) => (s.score === m.score && s.auto === m.auto && s.hz === m.hz && s.need === m.need ? s : { score: m.score, fps: m.fps, hz: m.hz, need: m.need, auto: m.auto, slow: m.slow }));
      } else if (m.t === "inside") setInside(m.at);
      else if (m.t === "fault") setFault(m);
      else { setUsing((u) => u.filter((x) => x !== m.part)); setProblem(`Your ${LABEL[m.part]} can't run here. ${m.why}`); }
    };
    return () => { w.terminate(); worker.current = null; };
  }, []);

  const use = useCallback((hardware: Hardware[]) => {
    setUsing(hardware); setFault(null); setBroken(null);
    send({ t: "use", hardware });
    if (hardware.includes("cpu")) count("core-own-cpu"); else if (hardware.length) count("core-own-part");
  }, [send]);
  const take = useCallback((found: Partial<Record<Hardware, BoardNetlist>>) => { setNets((n) => ({ ...n, ...found })); send({ t: "nets", nets: found }); }, [send]);

  // Your parts. Any already built on an earlier visit go straight in.
  useEffect(() => {
    let gone = false;
    (async () => {
      const r = await fetch("/api/core/parts").then((x) => (x.ok ? x.json() : null)).catch(() => null) as { signedIn: boolean; parts: Record<string, string> } | null;
      if (gone) return;
      setMine({ signedIn: !!r?.signedIn, code: r?.parts ?? {} });
      const found: Partial<Record<Hardware, BoardNetlist>> = {};
      for (const h of Object.keys(SLUG) as Hardware[]) { const code = r?.parts[SLUG[h]], net = code ? await cached(code) : null; if (net) found[h] = net; }
      if (gone || !Object.keys(found).length) return;
      take(found);
      use(found.cpu ? ["cpu"] : (Object.keys(found) as Hardware[]));
    })();
    return () => { gone = true; };
  }, [take, use]);

  const have = useMemo(() => (Object.keys(SLUG) as Hardware[]).filter((h) => mine?.code[SLUG[h]]), [mine]);
  const parts = have.filter((h) => h !== "cpu");

  /** Build whatever isn't built yet, then run on all of it. */
  async function install(want: Hardware[]) {
    setProblem(null);
    const ready: Hardware[] = [];
    for (const h of want) {
      if (!nets[h]) {
        setBuilding(h);
        const code = mine!.code[SLUG[h]], r = await synthesizeDesign("board", code);
        if (!r?.ok) { setProblem(`Your ${LABEL[h]} couldn't be synthesised. ${r?.error ?? ""}`); continue; }
        const net: BoardNetlist = { ports: r.ports, cells: r.cells };
        take({ [h]: net });
        void keep(code, net);
      }
      ready.push(h);
    }
    setBuilding(null);
    use(ready);
  }
  const toggle = (h: Hardware) => {
    if (building) return;
    if (using.includes(h)) use(using.filter((x) => x !== h));
    else void install([...using.filter((x) => x !== "cpu"), h]);
  };

  // Buttons: the keyboard while nothing else has it, and the pad on touch screens.
  const press = useCallback((bit: number, on: boolean) => {
    held.current = on ? held.current | bit : held.current & ~bit;
    send({ t: "keys", held: held.current });
    if (on) count("core-play");
  }, [send]);
  useEffect(() => {
    const key = (on: boolean) => (e: KeyboardEvent) => {
      const bit = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key], at = document.activeElement;
      if (!bit || e.ctrlKey || e.metaKey || e.altKey) return;
      const ours = !at || at === document.body || region.current === at;
      if (!ours && on) return;
      if (ours) e.preventDefault();
      if (!e.repeat) press(bit, on);
    };
    const down = key(true), up = key(false), drop = () => { held.current = 0; send({ t: "keys", held: 0 }); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", drop);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", drop); };
  }, [press, send]);

  const pick = (next: string) => {
    colours.current = PROGRAMS.find((p) => p.id === next)!.colours;
    setId(next); setFault(null);
    send({ t: "program", id: next });
  };
  const run = (on: boolean) => { setRunning(on); send({ t: "run", on }); if (on) setInside(null); };
  useEffect(() => { lineEl.current?.scrollIntoView({ block: "nearest" }); }, [inside?.line]);

  const lines = useMemo(() => program.src.trimEnd().split("\n"), [program]);
  const whole = using.includes("cpu"), nextStep = PARTS.find((p) => !mine?.code[p.slug]);
  const btn = "rounded-md border border-rim px-3.5 py-2 text-[14px] text-pale transition-colors hover:text-bright hover:border-ghost disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
  const go = "rounded-md bg-phosphor px-4 py-2 text-[14px] font-semibold text-void transition-colors hover:bg-phosphor/85 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
  const pad = (bit: number, name: string, d: string, at: string) => (
    <button type="button" aria-label={name} className={`${at} grid h-14 w-14 touch-none place-items-center rounded-lg bg-[#20252d] text-white active:bg-[#343b46]`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(bit, true); }} onPointerUp={() => press(bit, false)} onPointerCancel={() => press(bit, false)} onContextMenu={(e) => e.preventDefault()}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
    </button>
  );

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:gap-10">
        <section aria-label="The computer">
          <div role="group" aria-label="Program" className="mb-3 flex flex-wrap gap-1.5">
            {PROGRAMS.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => pick(p.id)}
                      className={`rounded-md px-3 py-1.5 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${p.id === id ? "bg-phosphor/15 text-phosphor" : "text-ghost hover:text-bright"}`}>
                {p.name}
              </button>
            ))}
          </div>
          <div ref={region} tabIndex={0} aria-label={`${program.name}. ${program.controls}`} data-theme="dark"
               className="rounded-xl bg-[#14171c] p-3 shadow-[0_18px_40px_-20px_rgba(0,0,0,.8)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor sm:p-4">
            <Screen ref={screen} label={`${program.name} on a 32 by 32 pixel screen`} />
            <div className="mt-3 flex min-h-[24px] items-baseline justify-between gap-4 text-[14px]">
              <span className="shrink-0 text-[#a3a9b8]">{program.score && <>{program.score} <span className="font-semibold tabular-nums text-white">{fmt(stats.score)}</span></>}</span>
              <span className="text-right text-[#a3a9b8]">{!running ? "Paused" : stats.auto && program.autopilot ? "Playing itself. Arrows take over." : program.controls}</span>
            </div>
          </div>
          <div className="mt-4 hidden grid-cols-3 justify-items-center gap-2 [@media(pointer:coarse)]:mx-auto [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:w-[190px]">
            {pad(BUTTON.up, "Up", "M12 6l7 9H5z", "col-start-2")}
            {pad(BUTTON.left, "Left", "M6 12l9-7v14z", "col-start-1 row-start-2")}
            {pad(BUTTON.right, "Right", "M18 12l-9 7V5z", "col-start-3 row-start-2")}
            {pad(BUTTON.down, "Down", "M12 18l-7-9h14z", "col-start-2 row-start-3")}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => run(!running)}>{running ? "Pause" : "Play"}</button>
            <button type="button" className={btn} disabled={running} onClick={() => send({ t: "step" })}>Step one instruction</button>
            <button type="button" className={btn} onClick={() => { setFault(null); send({ t: "restart" }); }}>Restart</button>
          </div>
          <p className="mt-3 text-[14px] text-ghost">{program.about}</p>
        </section>

        <section aria-labelledby="die">
          <h2 id="die" className="font-serif text-[22px]">{whole ? "This processor is yours" : using.length ? `${using.length} of 4 parts are yours` : "The processor"}</h2>
          <p className="mb-4 mt-1 min-h-[21px] text-[14px] text-ghost">
            {stats.hz > 0 && <>It can run {round(stats.hz)} instructions a second in your browser.{stats.need > 0 && !fault && ` ${program.name} needs ${round(stats.need)}.`}{stats.slow && " One of your parts uses more than the rising clock edge, which is slow to simulate."}{stats.fps < 15 && running && !fault && " That is too slow for full speed, so the game slows down with it."}</>}
          </p>
          <Die nets={nets} using={using} mine={have} glow={glow} onToggle={toggle} busyPart={building} />

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {have.includes("cpu") && !whole && <button type="button" className={go} disabled={!!building} onClick={() => install(["cpu"])}>Boot my whole CPU</button>}
            {parts.length > 0 && !parts.every((h) => using.includes(h)) && (
              <button type="button" className={have.includes("cpu") ? btn : go} disabled={!!building} onClick={() => install(parts)}>
                {parts.length === 1 ? `Swap in my ${LABEL[parts[0]]}` : `Swap in my ${parts.length} parts`}
              </button>
            )}
            {using.length > 0 && (
              <>
                <button type="button" className={btn} onClick={() => use([])}>Back to software</button>
                {broken
                  ? <button type="button" className={btn} onClick={() => { setBroken(null); setFault(null); send({ t: "break", part: null }); }}>Repair it</button>
                  : <button type="button" className={btn} onClick={() => { const part = using[Math.floor(Math.random() * using.length)]; setBroken(part); setFault(null); send({ t: "break", part }); }}>Break one gate</button>}
              </>
            )}
            {mine && !mine.signedIn && <Link href="/login?next=/core" className={go}>Sign in to use your own parts</Link>}
            {mine && nextStep && (
              <Link href={`/problems/${nextStep.slug}`} className={mine.signedIn && !parts.length ? go : btn}>{parts.length ? `Next: build the ${LABEL[nextStep.name]}` : `Build the ${LABEL[nextStep.name]}`}</Link>
            )}
            {(whole || have.includes("cpu")) && <Link href="/core/league" className={whole ? go : btn}>Enter it in the Core League</Link>}
            {mine?.signedIn && !nextStep && !have.includes("cpu") && <Link href={`/problems/${CPU_SLUG}`} className={btn}>Finish the CPU</Link>}
          </div>

          <div role="status" className="mt-4 min-h-[44px] text-[14px] text-pale">
            {building && <p>Turning your {LABEL[building]} into gates{synthToolsLoaded() ? "." : ". The first time, this downloads about 6 MB of tools."}</p>}
            {problem && <p className="whitespace-pre-line break-words text-danger">{problem}</p>}
            {broken && !fault && <p>One gate in your {LABEL[broken]} is stuck. This program hasn&apos;t needed it yet.</p>}
            {fault && (
              <p>
                <span className="font-semibold text-danger">First wrong answer at instruction {fmt(fault.fault.step + 1)}:</span>{" "}
                <code className="text-bright">{fault.text}</code> on line {fault.line}. {explain(fault.fault)}
              </p>
            )}
          </div>
        </section>
      </div>

      <section aria-labelledby="inside" className="mt-12">
        <h2 id="inside" className="font-serif text-[22px]">Inside {program.name}</h2>
        <p className="mt-1 text-[14px] text-ghost">
          {inside ? <>Next: <code className="text-bright">{inside.text}</code>, line {inside.line}, after {fmt(inside.steps)} instructions.</> : "The whole program, in RISC-V assembly. Pause to follow it one instruction at a time."}
        </p>
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <ol tabIndex={0} aria-label={`${program.name}, source code`} className="h-[420px] overflow-auto rounded-lg border border-rim bg-pit py-3 font-mono text-[13px] leading-[1.6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">
            {lines.map((text, i) => {
              const at = inside?.line === i + 1, hash = text.indexOf("#");
              return (
                <li key={i} ref={at ? lineEl : undefined} aria-current={at ? "step" : undefined} className={`flex whitespace-pre pr-4 ${at ? "bg-phosphor/15" : fault?.line === i + 1 ? "bg-danger/15" : ""}`}>
                  <span aria-hidden="true" className="w-12 shrink-0 select-none pr-3 text-right text-dim">{i + 1}</span>
                  <span className="text-pale">{hash < 0 ? text || " " : text.slice(0, hash)}{hash >= 0 && <span className="text-ghost">{text.slice(hash)}</span>}</span>
                </li>
              );
            })}
          </ol>
          <div>
            <h3 className="text-[14px] font-semibold text-bright">Registers</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 font-mono text-[13px]">
              {ABI.map((name, r) => (
                <div key={name} className={`flex justify-between border-b border-rim/50 py-[3px] ${inside?.touched === r && r ? "text-phosphor" : ""}`}>
                  <dt className={inside?.touched === r && r ? "" : "text-ghost"}>{name}</dt><dd className="tabular-nums">{inside ? show(inside.regs[r]) : "–"}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}
