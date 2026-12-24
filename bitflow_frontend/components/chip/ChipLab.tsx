"use client";
/**
 * components/chip/ChipLab.tsx — /chip: the chip itself (ChipView), what the picked tile and cell are doing, every tile in a list,
 * and adding your own. A new tile is checked here first, then laid out by the layout machine (POST /api/chip, then
 * GET /api/layout/<id>, then PUT /api/chip), which takes about as long as making tea.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ReportButton from "@/components/ReportButton";
import ShareButtons from "@/components/ShareButtons";
import { MAX_NAME, MAX_WEIGHT, STARTER, checkTile, codeProblem, nameProblem } from "@/lib/chip/rules";
import type { OnChip } from "@/lib/chip/server";
import { CELLS, pinsOf, type Tile } from "@/lib/chip/tile";
import { askAgain } from "@/lib/layout-poll";
import { synthesizeDesign } from "@/lib/synth/client";
import type { Live, Shown } from "./ChipView";

const Editor = dynamic(() => import("@/components/Editor"), { ssr: false, loading: () => <div className="h-full bg-pit" /> });
const ChipView = dynamic(() => import("./ChipView"), { ssr: false, loading: () => <div className="h-[min(62svh,640px)] min-h-[320px] rounded-xl border border-rim bg-[#030604]" /> });

type Item = Omit<OnChip, "tile"> & Shown;
interface Data { tiles: Item[]; mine: { name: string; code: string } | null }
const DRAFT = "bitflow_chip_tile", n = (x: number) => x.toLocaleString("en");
const unpack = async (b64: string): Promise<Tile> => new Response(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
async function load(): Promise<Data> {
  const r = await fetch("/api/chip"); if (!r.ok) throw new Error();
  const d = await r.json() as { tiles: OnChip[]; mine: Data["mine"] };
  return { mine: d.mine, tiles: await Promise.all(d.tiles.map(async (t) => ({ ...t, tile: await unpack(t.tile) }))) };
}
/** Pins as an engineer would write them: Y = !(A & B). */
const formula = (kind: string) => Object.entries(CELLS[kind].o).map(([o, f]) => `${o} = ${CELLS[kind].ff ? (/_N|!/.test(f) ? "the stored bit, inverted" : "the stored bit") : f}`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function ChipLab({ signedIn, minor, first }: { signedIn: boolean; minor: boolean; first: string | null }) {
  const [data, setData] = useState<Data | null>(null), [failed, setFailed] = useState(false), [picked, setPicked] = useState<string | null>(null), [cell, setCell] = useState<number | null>(null), [input, setInput] = useState<number | null>(null), [live, setLive] = useState<Live | null>(null);
  const view = useRef<HTMLDivElement>(null);
  const pick = useCallback((id: string | null) => { setPicked(id); setCell(null); setInput(null); setLive(null); }, []);
  const refresh = useCallback(async () => { setFailed(false); try { const d = await load(); setData(d); return d; } catch { setFailed(true); return null; } }, []);
  useEffect(() => { void refresh().then((d) => { if (first && d?.tiles.some((t) => t.id === first)) pick(first); }); }, [refresh, first, pick]);
  const show = (id: string) => { pick(id); view.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };

  const tile = data?.tiles.find((t) => t.id === picked), c = tile && cell !== null ? tile.tile.cells[cell] : null, total = data?.tiles.reduce((a, t) => a + t.cells, 0) ?? 0;
  const link = "text-info hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
  const bits = (value: number, set?: (bit: number) => void) => (
    <div className="flex gap-1.5">{[7, 6, 5, 4, 3, 2, 1, 0].map((b) => { const on = value >> b & 1; return set
      ? <button key={b} type="button" role="switch" aria-checked={!!on} aria-label={`in[${b}]`} onClick={() => set(b)} className={`h-9 w-7 rounded border font-mono text-[13px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor ${on ? "border-info bg-info/20 text-bright" : "border-rim bg-pit text-ghost"}`}>{on}</button>
      : <span key={b} className={`grid h-9 w-7 place-items-center rounded-full border font-mono text-[13px] ${on ? "border-phosphor bg-phosphor/25 text-bright" : "border-rim bg-pit text-ghost"}`}>{on}</span>; })}</div>);

  return (
    <>
      <div ref={view} className="mt-8 grid scroll-mt-20 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {data ? <ChipView tiles={data.tiles} picked={picked} onPick={pick} cell={cell} onCell={setCell} input={input} onLive={setLive} />
          : <div className="grid h-[min(62svh,640px)] min-h-[320px] place-items-center rounded-xl border border-rim bg-[#030604] text-[14px] text-ghost">{failed ? <span>The chip didn&apos;t load. <button type="button" className={link} onClick={() => void refresh()}>Try again</button></span> : "Loading the chip…"}</div>}
        <section aria-label="What you picked" className="min-w-0 text-[14px] text-pale">
          {tile ? <>
            <h2 className="break-words font-serif text-[24px] leading-tight text-bright">{tile.name}</h2>
            <p className="mt-1 text-ghost">{tile.you ? "Your tile" : <>by {tile.profile ? <Link href={`/u/${tile.profile}`} className={link}>{tile.owner}</Link> : tile.owner}</>}</p>
            {tile.hidden && <p className="mt-3 rounded-lg border border-warn/40 bg-warn/5 p-3">Reported, and hidden from everyone but {tile.you ? "you" : "its owner"} until someone at BitFlow has looked at it.</p>}
            {tile.note && <p className="mt-3">{tile.note}</p>}
            <p className="mt-3 tabular-nums">{n(tile.cells)} cells{tile.areaUm2 ? `, ${n(Math.round(tile.areaUm2))} µm² of logic` : ""}. {n(tile.weight)} of {n(MAX_WEIGHT)} gates used.</p>
            <h3 className="mt-5 font-mono text-[13px] text-info">in</h3>
            <div className="mt-1.5">{bits(live?.input ?? 0, (b) => setInput((live?.input ?? 0) ^ (1 << b)))}</div>
            <p className="mt-1.5 text-[13px] text-ghost">{input === null ? "Counting up on its own. Press a bit to take over." : <button type="button" className={link} onClick={() => setInput(null)}>Let it count again</button>}</p>
            <h3 className="mt-4 font-mono text-[13px] text-phosphor">out</h3>
            <div className="mt-1.5">{bits(live?.out ?? 0)}</div>
            <p className="mt-1.5 font-mono text-[13px] text-ghost">{live?.out ?? 0} · 0x{(live?.out ?? 0).toString(16).padStart(2, "0")} · cycle {n(live?.cycle ?? 0)}</p>
            <div className="mt-5 border-t border-rim/60 pt-4">
              {c ? <>
                <p className="font-mono text-[13px] text-bright">sky130_fd_sc_hd__{c[0]}{c[1] && `_${c[1]}`}</p>
                <p className="mt-1.5">{live?.cell?.index === cell && live.cell.value !== null ? <>Its output is <span className="font-mono text-bright">{live.cell.value}</span>.</> : "Part of the clock tree: it carries clk to the registers."}</p>
                {formula(c[0]).map((f) => <p key={f} className="mt-1 break-words font-mono text-[13px] text-ghost">{f}</p>)}
                <p className="mt-2 text-[13px] text-ghost">Blue lines come from the cells that drive it, green ones go to the cells it drives ({pinsOf(c[0]).length} pins). The lines are straight; the real wires turn corners.</p>
              </> : <p className="text-ghost">Click any cell to see what it is and what it&apos;s wired to.</p>}
            </div>
            {!tile.hidden && <ShareButtons className="mt-5" path={`/chip?tile=${tile.id}`} text={tile.you ? `My design as a finished chip layout, running in the browser: ${tile.name}` : `A real chip layout, running in the browser: ${tile.name}`} />}
            {!tile.house && !tile.you && signedIn && <div className="mt-5"><ReportButton key={tile.id} kind="tile" refId={tile.id} /></div>}
          </> : <>
            <h2 className="font-serif text-[24px] leading-tight text-bright">{data ? `${data.tiles.length} tiles, ${n(total)} real cells` : "One chip"}</h2>
            <p className="mt-3">Each square is one design, placed and wired for SkyWater&apos;s 130 nm process. Every bar in it is a real logic cell, at its real place and width.</p>
            <p className="mt-3">A cell lights up when its output changes. That isn&apos;t an effect: your browser is simulating those same cells, wired as they are on the chip.</p>
            <dl className="mt-5 space-y-2">{[["#2f8f52", "Logic"], ["#3f8fd0", "Registers"], ["#c89a2a", "Clock tree"]].map(([colour, what]) => <div key={what} className="flex items-center gap-2.5"><dt aria-hidden className="h-2.5 w-6 rounded-sm" style={{ background: colour }} /><dd>{what}</dd></div>)}</dl>
            <p className="mt-5 text-ghost">Click a tile to go inside. Drag to move; pinch, or hold Ctrl and scroll, to zoom.</p>
          </>}
        </section>
      </div>

      <section aria-labelledby="tiles" className="mt-14">
        <h2 id="tiles" className="font-serif text-[22px]">On the chip</h2>
        <ul className="mt-3 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {data?.tiles.map((t) => <li key={t.id} className="border-b border-rim/50"><button type="button" aria-pressed={t.id === picked} onClick={() => show(t.id)} className={`flex w-full items-baseline justify-between gap-3 py-2.5 text-left text-[15px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${t.id === picked ? "text-phosphor" : "text-bright hover:text-phosphor"}`}><span className="min-w-0 truncate">{t.name}</span><span className="shrink-0 text-[13px] text-ghost">{t.you ? "you" : t.owner}, <span className="tabular-nums">{n(t.cells)}</span> cells</span></button></li>)}
        </ul>
      </section>
      <AddTile signedIn={signedIn} minor={minor} mine={data?.mine ?? null} onAdded={async (id) => { await refresh(); show(id); }} onGone={async () => { pick(null); await refresh(); }} />
    </>
  );
}

const BUSY = "Someone else's chip is on the machine. Yours is next in line; keep this page open.";
function AddTile({ signedIn, minor, mine, onAdded, onGone }: { signedIn: boolean; minor: boolean; mine: Data["mine"]; onAdded: (id: string) => Promise<void>; onGone: () => Promise<void> }) {
  const [name, setName] = useState(""), [code, setCode] = useState(STARTER), [step, setStep] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [good, setGood] = useState<string | null>(null);
  const run = useRef(0), touched = useRef(false);
  useEffect(() => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null"); if (typeof d?.code === "string") { touched.current = true; setCode(d.code); setName(String(d.name ?? "")); } } catch { /* storage is off */ } return () => { run.current++; }; }, []);      // eslint-disable-line react-hooks/exhaustive-deps -- `run` is a counter, not a node
  useEffect(() => { if (mine && !touched.current) { setCode(mine.code); setName(mine.name); } }, [mine]);
  const keep = (next: { name: string; code: string }) => { touched.current = true; setName(next.name); setCode(next.code); setGood(null); try { localStorage.setItem(DRAFT, JSON.stringify(next)); } catch { /* storage is off */ } };

  const check = async (): Promise<boolean> => {
    setError(null); setGood(null); setStep("Checking the size…");
    try {
      const bad = codeProblem(code); if (bad) { setError(bad); return false; }
      const net = await synthesizeDesign("gates", code); if (!net?.ok) { setError(String(net?.error ?? "The design doesn't synthesise.")); return false; }
      const c = checkTile({ ports: net.ports, cells: net.cells }); if (!c.ok) { setError(c.error); return false; }
      setGood(`It fits: ${n(c.weight)} of ${n(MAX_WEIGHT)} gates, with ${n(c.ffs)} flip-flop${c.ffs === 1 ? "" : "s"}.`); return true;
    } finally { setStep(null); }
  };
  const send = async (method: "POST" | "PUT", body: object) => { const r = await fetch("/api/chip", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null); return { ok: !!r?.ok, status: r?.status ?? 0, body: await r?.json().catch(() => null) as { id?: string; error?: string; busy?: boolean } | null }; };
  const add = async () => {
    const clean = name.replace(/\s+/g, " ").trim(), bad = nameProblem(clean); if (bad) { setError(bad); return; }
    if (!(await check())) return;
    const my = ++run.current, stale = () => run.current !== my, fail = (m?: string | null) => { if (!stale()) { setStep(null); setError(m ?? "No answer. Check your connection and try again."); } };
    setStep("Asking for the layout machine…");
    let id = "";
    while (!id) {
      const r = await send("POST", { name: clean, code }); if (stale()) return;
      if (r.ok && r.body?.id) id = r.body.id; else if (r.body?.busy) { setStep(BUSY); await wait(8000); if (stale()) return; } else return fail(r.body?.error);
    }
    setStep("Laying it out. This takes two to five minutes; keep this page open.");
    for (let misses = 0; ;) {
      const asked = performance.now(), r = await fetch(`/api/layout/${id}`).catch(() => null), j = await r?.json().catch(() => null); if (stale()) return;
      if (!r?.ok || !j) { if (r?.status === 404 || ++misses > 4) return fail(j?.error); await wait(3000); continue; }
      misses = 0;
      if (j.state === "failed") return fail(j.message ?? "The layout didn't finish.");
      if (j.state === "done") break;
      if (j.stage) setStep(`Laying it out: ${j.stage}. This takes two to five minutes; keep this page open.`);
      await new Promise<void>((again) => { askAgain(asked, again); }); if (stale()) return;
    }
    setStep("Putting it on the chip…");
    let r = await send("PUT", { id, name: clean, code }); if (!r.ok && r.status >= 500) r = await send("PUT", { id, name: clean, code });
    if (stale()) return; if (!r.ok || !r.body?.id) return fail(r.body?.error);
    setStep(null); setGood("It's on the chip."); await onAdded(r.body.id);
  };
  const remove = async () => { if (!window.confirm("Take your tile off the chip? Its layout is deleted too.")) return; const r = await fetch("/api/chip", { method: "DELETE" }).catch(() => null); if (!r?.ok) { setError("Couldn't take it off. Try again."); return; } setGood("Your tile is off the chip."); await onGone(); };

  const btn = "rounded-md border border-rim px-3.5 py-2 text-[14px] text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
  return (
    <section aria-labelledby="add" className="mt-14 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <h2 id="add" className="font-serif text-[22px]">{mine ? "Change your tile" : "Add your own"}</h2>
        <div className="mt-3 h-[400px] overflow-hidden rounded-xl border border-rim"><Editor value={code} onChange={(v: string) => keep({ name, code: v })} language="verilog" lint readOnly={!!step} /></div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="tile-name" className="text-[14px] text-ghost">Name</label>
          <input id="tile-name" value={name} maxLength={MAX_NAME} disabled={!!step} onChange={(e) => keep({ name: e.target.value, code })} className="w-52 rounded-md border border-rim bg-pit px-3 py-2 text-[14px] text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor" />
          <button type="button" className={btn} disabled={!!step} onClick={() => void check()}>Check the size</button>
          {signedIn ? <button type="button" disabled={!!step || !name.trim()} onClick={() => void add()} className="rounded-md bg-phosphor px-4 py-2 text-[14px] font-semibold text-void transition-colors hover:bg-phosphor/85 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor">{mine ? "Lay it out and replace" : "Lay it out and add"}</button>
            : <p className="text-[14px] text-ghost"><Link href="/login?next=/chip" className="text-info hover:underline">Sign in</Link> to put it on the chip. Checking needs no account.</p>}
          {mine && !step && <button type="button" className={btn} onClick={() => void remove()}>Take it off</button>}
        </div>
        <div role="status" className="mt-3 text-[14px]">
          {step && <p className="text-pale">{step}</p>}
          {good && !step && <p className="text-phosphor">{good}</p>}
          {error && <p className="whitespace-pre-wrap break-words rounded-lg border border-danger/40 bg-danger/5 p-3 text-pale">{error}</p>}
        </div>
      </div>
      <ul className="space-y-2.5 self-start text-[14px] text-pale lg:mt-11">
        <li>One tile each. A new one takes the old one&apos;s place.</li>
        <li>Your code isn&apos;t shown. {minor ? "Only you see the name you give it; everyone else sees “Student” with a short code. Its cells and how they’re wired are shown" : "The tile’s name, your username, its cells and how they’re wired are"}, so someone could work out what your circuit does.</li>
        <li>Registers start at 0, or at whatever you give them while rst is 1. All of them run on the rising edge of clk.</li>
        <li>It counts as one of your 10 chip layouts a day.</li>
      </ul>
    </section>
  );
}
