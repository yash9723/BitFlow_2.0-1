"use client";
/**
 * components/fab/WaferLab.tsx — the second part of /fab: dust falls on a wafer of chips, and every chip it hurts is tested (lib/fab/worker.ts). Press a broken chip to see the
 * speck on its wires. The chip is ours, or the one somebody brought along from /live.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTTON, FOCUS, useCanvas } from "@/components/fab/canvas";
import WaferDisc from "@/components/fab/WaferDisc";
import { STAGE } from "@/lib/fab/draw";
import type { Answer, Ask, Chip, Design, Order, Picture, Wound } from "@/lib/fab/run";
import { FROM_LIVE } from "@/lib/fab/carry";
import type { Pose } from "@/lib/fab/scene";
import { heightOf, wiresOf } from "@/lib/fab/wound";
import { WAFER, places } from "@/lib/fab/wafer";

const Chip3D = dynamic(() => import("@/components/fab/Chip3D"), { ssr: false });

const DUST = [0.5, 1, 2, 5, 10, 20, 40, 80], AREA = [10, 25, 50, 100, 200, 400, 600], TICKS = [10, 100, 1000], GOOD = "#1c6b47", BAD = "#e5484d", MISSED = "#f5c542", METAL = ["#4db8ff", "#e879f9", "#f5a524", "#34d399"];
/** Nothing is cut away here. */
const LEFT = { axis: "h", at: 0 } as const;
const missed = (c: Chip) => c.wounds.length > 0 && c.wounds.every((w) => w.cycle < 0);
const pct = (v: number) => `${(v * 100).toFixed(v > 0.995 && v < 1 ? 2 : 1)}%`;

const told = (w: Wound) => {
  const metal = `metal ${w.layer + 1}`, rail = w.nets.some((n) => n < 2), size = `${(w.r * 2).toFixed(w.r < 0.5 ? 2 : 1)} µm`;
  const what = w.kind === "missing" ? `It left a hole while ${metal} was being made, and ${w.nets.length > 1 ? `cut ${w.nets.length} wires` : "cut a wire"}.` : `It left extra metal while ${metal} was being made, and joined ${rail ? "a wire to the power supply" : w.nets.length > 2 ? `${w.nets.length} wires` : "two wires"}.`;
  const then = w.why === "clock" ? "That was the clock. Nothing on this chip moves any more." : w.why === "power" ? "Plus and minus are joined. This chip only gets hot." : w.why === "swings" ? "The wire now depends on itself, and never settles." : w.cycle < 0 ? "The test didn't notice. This chip gets sold." : `The first wrong answer comes in tick ${w.cycle + 1}.`;
  return { size, what, then };
};

export default function WaferLab({ design: ours }: { design: Design }) {
  const root = useRef<HTMLDivElement>(null), worker = useRef<Worker | null>(null), id = useRef(0), [near, setNear] = useState(false), [design, setDesign] = useState<Design | null>(null), [chip, setChip] = useState<Picture | null>(null), [chips, setChips] = useState<Chip[]>([]), [error, setError] = useState<string | null>(null), [pick, setPick] = useState<number | null>(null), counted = useRef(false);
  const [dust, setDust] = useState(4), [area, setArea] = useState(3), [clumps, setClumps] = useState(false), [ticks, setTicks] = useState(1), [seed, setSeed] = useState(3), [price, setPrice] = useState("1000");
  const order: Order = useMemo(() => ({ dust: DUST[dust], area: AREA[area], clumps: clumps ? 2 : 0, cycles: TICKS[ticks], seed }), [dust, area, clumps, ticks, seed]);

  // The chip is only laid out once somebody comes near this part of the page. A link from another page doesn't scroll to it by itself.
  useEffect(() => { if (window.location.hash === "#wafer") { setNear(true); document.getElementById("wafer")?.scrollIntoView(); return; } const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "500px" }); if (root.current) io.observe(root.current); return () => io.disconnect(); }, []);
  useEffect(() => { let mine: Design | null = null; try { mine = JSON.parse(sessionStorage.getItem(FROM_LIVE) ?? "null"); } catch { /* ours, then */ } setDesign(mine ?? ours); }, [ours]);
  useEffect(() => {
    if (!near || !design) return; const w = new Worker(new URL("../../lib/fab/worker.ts", import.meta.url), { type: "module" }); worker.current = w; setChip(null); setError(null);
    w.onmessage = (e: MessageEvent<Answer>) => { const a = e.data; if ("error" in a) setError(a.error); else if ("picture" in a) setChip(a.picture); else if (a.id === id.current) { setChips(a.chips); setPick((p) => (p !== null && a.chips[p]?.wounds.length ? p : null)); } };
    w.onerror = () => setError("The wafer couldn't be made in this browser."); w.postMessage({ id: 0, design } satisfies Ask); return () => w.terminate();
  }, [near, design]);
  useEffect(() => { if (!chip) return; const go = setTimeout(() => worker.current?.postMessage({ id: ++id.current, order } satisfies Ask), 60); return () => clearTimeout(go); }, [chip, order]);
  const change = (f: () => void) => { f(); if (!counted.current) { counted.current = true; navigator.sendBeacon?.("/api/core/event?name=fab-wafer"); } };

  const hurt = chips.filter((c) => c.wounds.length).length, slip = chips.filter(missed).length, good = chips.length - hurt, side = Math.sqrt(order.area), x = chip ? (order.dust * order.area / 100) * chip.share : 0, book = clumps ? (1 + x * 2) ** -0.5 : Math.exp(-x), cost = Number(price.replace(",", "."));
  const [map, paint] = useCanvas((g, { w, h }) => {
    const k = Math.min(w, h) / (WAFER + 6), X = (v: number) => w / 2 + v * k, Y = (v: number) => h / 2 - v * k; g.clearRect(0, 0, w, h); g.beginPath(); g.arc(w / 2, h / 2, (WAFER / 2) * k, 0, 7); g.fillStyle = "#10181d"; g.fill(); g.lineWidth = Math.max(1, k * 0.4); g.strokeStyle = "#33424a"; g.stroke();
    const s = side * k, gap = Math.min(s * 0.12, 2 * (w / (map.current?.clientWidth || w)));
    (chips.length ? chips : places(side).map((p) => ({ ...p, specks: 0, wounds: [] as Wound[] }))).forEach((c, i) => {
      const slipped = missed(c), bad = c.wounds.length > 0, l = X(c.x) - s / 2 + gap / 2, t = Y(c.y) - s / 2 + gap / 2, z = s - gap; g.fillStyle = !chips.length ? "#1a242a" : slipped ? MISSED : bad ? BAD : GOOD; g.fillRect(l, t, z, z);
      if (bad && z > 7) { g.strokeStyle = "rgba(5,8,11,.8)"; g.lineWidth = Math.max(1, z * 0.1); g.beginPath(); if (slipped) { g.arc(l + z / 2, t + z / 2, z * 0.2, 0, 7); } else { g.moveTo(l + z * 0.28, t + z * 0.28); g.lineTo(l + z * 0.72, t + z * 0.72); g.moveTo(l + z * 0.72, t + z * 0.28); g.lineTo(l + z * 0.28, t + z * 0.72); } g.stroke(); }
      if (i === pick) { g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(2, z * 0.08); g.strokeRect(l - 1, t - 1, z + 2, z + 2); }
    });
  });
  useEffect(paint, [chips, pick, side, paint]);
  const [flat, setFlat] = useState(false), dies = useMemo(() => (chips.length ? chips.map((c) => ({ x: c.x, y: c.y, state: !c.wounds.length ? 0 : missed(c) ? 2 : 1 }) as const) : places(side).map((p) => ({ ...p, state: 0 as const }))), [chips, side]);
  const press = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(), k = Math.min(r.width, r.height) / (WAFER + 6), u = (e.clientX - r.left - r.width / 2) / k, v = (r.height / 2 - (e.clientY - r.top)) / k; const i = chips.findIndex((c) => Math.abs(c.x - u) < side / 2 && Math.abs(c.y - v) < side / 2); setPick(i >= 0 && chips[i].wounds.length ? i : null); };
  const next = () => { const list = chips.map((c, i) => (c.wounds.length ? i : -1)).filter((i) => i >= 0); if (list.length) setPick(list[(list.indexOf(pick ?? -1) + 1) % list.length]); };

  const wound = pick === null ? null : chips[pick]?.wounds[0] ?? null, words = wound && told(wound);
  const [wires, paintWires] = useCanvas((g, { w, h }) => {
    g.fillStyle = STAGE; g.fillRect(0, 0, w, h); if (!chip) return; const span = wound ? Math.max(5, wound.r * 7) : Math.max(chip.w, chip.h) * 1.05, k = Math.min(w, h) / span, cx = wound?.x ?? chip.w / 2, cy = wound?.y ?? chip.h / 2, X = (v: number) => w / 2 + (v - cx) * k, Y = (v: number) => h / 2 - (v - cy) * k;
    chip.metal.forEach((l, m) => { for (let i = 0; i < l.length; i += 5) { const on = wound && l[i] > 1 && wound.nets.includes(l[i]), first = on && l[i] === wound.nets.find((n) => n > 1); g.globalAlpha = !wound ? 0.6 : on ? 1 : m === wound.layer ? 0.45 : 0.16; g.fillStyle = on ? (first ? "#ff6b6b" : "#ffc24d") : l[i] < 2 ? "#3a4a53" : METAL[m]; g.fillRect(X(l[i + 1]), Y(l[i + 4]), (l[i + 3] - l[i + 1]) * k, (l[i + 4] - l[i + 2]) * k); } });
    g.globalAlpha = 1; if (wound) { g.beginPath(); g.arc(X(wound.x), Y(wound.y), wound.r * k, 0, 7); if (wound.kind === "extra") { g.fillStyle = "rgba(231,215,176,.92)"; g.fill(); } else { g.fillStyle = STAGE; g.fill(); g.setLineDash([6, 5]); } g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
  });
  useEffect(paintWires, [chip, wound, paintWires]);
  // The same in three dimensions: the camera flies from the whole chip down to the speck.
  const [flatWires, setFlatWires] = useState(false), blocks = useMemo(() => (chip ? wiresOf(chip, wound) : null), [chip, wound]);
  const pose = useCallback((ratio: number): Pose => { const big = ratio > 1.7, w = chip?.w ?? 1, h = chip?.h ?? 1; if (!wound) { const see = Math.max(w * (big ? 2.6 : 1.4), h * ratio * 0.95); return { az: -24, el: 44, wide: see, at: [w / 2 - (big ? see * 0.13 : 0), h / 2, 1.5] }; } const see = Math.max(big ? 6.4 : 3.4, wound.r * (big ? 22 : 11)); return { az: -26, el: 48, wide: see, at: [wound.x - (big ? see * 0.12 : 0), wound.y, heightOf(wound.layer) - 0.1] }; }, [chip, wound]);

  const slider = (label: string, list: number[], v: number, set: (n: number) => void, say: string) => <label className="block text-body text-bright"><span className="flex flex-wrap justify-between gap-x-4"><span>{label}</span><span className="font-mono text-pale">{say}</span></span><input type="range" min={0} max={list.length - 1} value={v} onChange={(e) => change(() => set(Number(e.target.value)))} aria-valuetext={say} className={`mt-2 block w-full accent-[rgb(var(--bf-phosphor))] ${FOCUS}`} /></label>;
  return (
    <div ref={root}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <div role="img" onPointerDown={press} aria-label={chips.length ? `A wafer with ${chips.length} chips: ${good} work, ${hurt - slip} are broken and found, ${slip} are broken and missed` : "A wafer"} className="relative mx-auto aspect-square w-full max-w-[680px] cursor-pointer">{flat ? <canvas ref={map} aria-hidden className="block h-full w-full" /> : <WaferDisc dies={dies} side={side} pick={pick} probe blank={!chips.length} onFail={() => setFlat(true)} className="block h-full w-full drop-shadow-[0_24px_40px_rgba(0,0,0,.45)]" />}</div>
          <ul className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 text-small text-pale">{([[GOOD, "works"], [BAD, "broken, and the test sees it"], [MISSED, "broken, and the test misses it"]] as const).map(([c, s]) => <li key={s} className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: c }} />{s}</li>)}</ul>
        </div>
        <div className="min-w-0 space-y-7">
          <div className="space-y-5">
            {slider("Dust in the air", DUST, dust, setDust, `${DUST[dust]} specks on every cm²`)}
            {slider("Size of one chip", AREA, area, setArea, `${AREA[area]} mm²`)}
            {slider("Length of the test", TICKS, ticks, setTicks, `${TICKS[ticks].toLocaleString("en")} clock ticks`)}
            <div className="flex flex-wrap items-center gap-2"><button type="button" aria-pressed={!clumps} className={`${BUTTON}`} onClick={() => change(() => setClumps(false))}>Dust falls evenly</button><button type="button" aria-pressed={clumps} className={`${BUTTON}`} onClick={() => change(() => setClumps(true))}>It falls in clumps</button><button type="button" className={BUTTON} disabled={!chip} onClick={() => change(() => setSeed(seed + 1))}>Run another wafer</button></div>
          </div>
          {error ? <p role="alert" className="text-body text-danger">{error}</p> : !chips.length ? <p role="status" className="text-body text-ghost">Laying out the chip…</p> : (
            <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-3 border-t border-rim/60 pt-6 text-body text-pale">
              <dt className="text-right font-mono text-lead tabular-nums text-bright">{pct(good / chips.length)}</dt><dd>of {chips.length} chips work. The textbook formula says {pct(book)}.</dd>
              <dt className={`text-right font-mono text-lead tabular-nums ${slip ? "text-warn" : "text-bright"}`}>{slip}</dt><dd>{slip === 1 ? "broken chip gets" : "broken chips get"} past the test and {slip === 1 ? "goes" : "go"} to customers.</dd>
              <dt className="text-right font-mono text-lead tabular-nums text-bright">{good && cost > 0 ? (cost / good).toFixed(cost / good < 10 ? 2 : 0) : "–"}</dt><dd>is what each good chip costs, if a wafer costs <input aria-label="What one wafer costs" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.,]/g, "").slice(0, 8))} className={`w-24 rounded-md border border-rim bg-pit px-2 py-0.5 font-mono text-bright ${FOCUS}`} />.</dd>
            </dl>
          )}
        </div>
      </div>
      <div className="relative mt-12 overflow-hidden rounded-2xl" style={{ background: STAGE }}>
        <div role="img" aria-label={words ? `The speck on the chip's wires. ${words.what}` : "The chip's wires from above"} className="relative aspect-square w-full sm:aspect-[4/3] lg:aspect-[2.4/1]">{blocks && chip && !flatWires ? <Chip3D blocks={blocks} w={chip.w} h={chip.h} step={0} cut={LEFT} clear pose={pose} ease={3.4} onFail={() => setFlatWires(true)} className="absolute inset-0" /> : <canvas ref={wires} aria-hidden className="absolute inset-0 h-full w-full" />}</div>
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(7,11,14,.95)_0%,rgba(7,11,14,.78)_20%,rgba(7,11,14,0)_42%)] lg:block" />
        <div className="inset-y-0 left-0 z-10 flex flex-col items-start p-5 sm:p-7 lg:pointer-events-none lg:absolute lg:w-[32%]">
          <h3 className="text-lead font-semibold text-balance text-[#f2f4fb] sm:text-[1.35rem]">{wound ? "What happened to this one" : `The wires of ${chip?.name ?? "the chip"}`}</h3>
          <div aria-live="polite" className="mt-4 max-w-[44ch] space-y-3 text-body text-pretty text-[#c0c6d8]">{wound && words ? <><p>A speck of dust, {words.size} across.</p><p>{words.what}</p><p className={wound.cycle < 0 ? "text-[#ffc24d]" : "font-semibold text-white"}>{words.then}</p>{chips[pick!].wounds.length > 1 && <p className="text-small text-[#8d95ab]">This chip got {chips[pick!].wounds.length} harmful specks. This is the first.</p>}</> : <p>Press a broken chip on the wafer. Of all the dust that lands, only {chip ? pct(chip.share) : "a little"} does any harm here. The rest falls between the wires, or is too small.</p>}</div>
          <button type="button" className={`${BUTTON} pointer-events-auto mt-6 !border-white/20 !text-[#e8ebf5] hover:!border-white/45`} disabled={!hurt} onClick={next}>{wound ? "Next broken chip" : "Look at a broken chip"}</button>
        </div>
      </div>
      {design && design !== ours && <p className="mt-8 text-small text-ghost">These are your chips, from the live chip page. <button type="button" onClick={() => { try { sessionStorage.removeItem(FROM_LIVE); } catch { /* fine */ } setChips([]); setPick(null); setDesign(ours); }} className={`text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>Use ours instead</button></p>}
    </div>
  );
}
