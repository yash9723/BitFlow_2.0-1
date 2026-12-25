"use client";
/**
 * components/chip/HowItWorks.tsx — the story of one tile (/chip/how). The words scroll; the tile stays beside them and shows what
 * they're about. In the last part a click on a cell breaks it, and the comparison that guards the chip (lib/chip/faults.ts) runs
 * right here. Every number is measured: FACTS by scripts/chip-faults.check.ts, the speeds on the machine the text names.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CYCLES, FACTS, FILM, faultsOf, firstWrong, inputs, outputs, stuck } from "@/lib/chip/faults";
import { CLOCK, FLOOR, GLOW, LOGIC, REGISTER, ROW_UM, paintOf } from "@/lib/chip/paint";
import { runTile } from "@/lib/chip/run";
import { CELLS, TILE_UM, pinsOf, toNet, treeOf, widthOf, type Tile } from "@/lib/chip/tile";

type Show = "run" | "kinds" | "cell" | "clock" | "break";
const n = (v: number) => v.toLocaleString("en-US");
const LINK = "text-info underline underline-offset-4 decoration-rim hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
const BUTTON = "rounded-md border border-rim px-3 py-1.5 text-[14px] text-pale transition-colors hover:border-ghost hover:text-bright aria-pressed:border-phosphor aria-pressed:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
/** The exclusive-or whose wiring is shown: one bit of the adder. */
const isExample = (kind: string) => kind === "xor2";

/** The tile: running, or with only what the text is about at full strength. */
function Drawing({ tile, show, picked, onPick, broken }: { tile: Tile; show: Show; picked: number | null; onPick: (cell: number) => void; broken: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), state = useRef({ show, picked, broken, dirty: true }); Object.assign(state.current, { show, picked, broken, dirty: true });
  useEffect(() => {
    const el = canvas.current!, g = el.getContext("2d")!, sim = runTile(tile), clock = treeOf(tile, "clk").cells, lit = new Uint8Array(tile.cells.length), calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /** The part of the tile in view: its lower left corner and how much of the width it takes. */
    const all = { x: 0, y: 0, w: TILE_UM }; let raf = 0, last = performance.now(), owed = 0, cycle = 0, seen = true, view = all;
    const tick = () => { sim.step(0, cycle++ < 2 ? 1 : 0); sim.changed((c) => { lit[c] = 255; }); };
    for (let i = 0; i < 4; i++) tick();
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); el.width = Math.round(el.clientWidth * d); el.height = el.width; state.current.dirty = true; }, ro = new ResizeObserver(size); ro.observe(el); size();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(el);
    const insOf = (i: number) => (tile.cells[i].slice(4, 4 + CELLS[tile.cells[i][0]].i.length) as number[]).filter((x) => x > 1), outsOf = (i: number) => tile.cells[i].slice(4 + CELLS[tile.cells[i][0]].i.length) as number[];
    const wiredTo = (i: number) => { const from = new Set(insOf(i)), to = new Set(outsOf(i)); return tile.cells.map((_, k) => k).filter((k) => k !== i && (outsOf(k).some((x) => from.has(x)) || insOf(k).some((x) => to.has(x)))); };
    /** The square around a cell and what it's wired to. */
    const around = (i: number) => { const c = [i, ...wiredTo(i)].map((k) => tile.cells[k]), x0 = Math.min(...c.map((k) => k[2])), x1 = Math.max(...c.map((k) => k[2] + widthOf(k[0], k[1]))), y0 = Math.min(...c.map((k) => k[3])), y1 = Math.max(...c.map((k) => k[3] + ROW_UM)), w = Math.max(x1 - x0, y1 - y0) * 1.3; return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - w) / 2, w }; };
    const example = tile.cells.findIndex((c) => isExample(c[0])), close = around(example);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(100, t - last), { show, picked, broken } = state.current; last = t; if (!seen) return;
      const moves = show !== "break" && !calm;
      if (moves) { owed += dt * 6 / 1000; if (owed >= 1) { owed %= 1; tick(); } for (let i = 0; i < lit.length; i++) lit[i] = Math.max(0, lit[i] - dt * 0.9); }
      const to = show === "cell" ? close : all, still = Math.abs(to.w - view.w) + Math.abs(to.x - view.x) + Math.abs(to.y - view.y) < 0.05, by = calm || still ? 1 : 1 - Math.exp(-dt / 160);
      if (!moves && !state.current.dirty && view === to) return; state.current.dirty = false;
      view = by === 1 ? to : { x: view.x + (to.x - view.x) * by, y: view.y + (to.y - view.y) * by, w: view.w + (to.w - view.w) * by };
      const k = el.width / view.w, X = (x: number) => (x - view.x) * k, Y = (y: number) => el.height - (y - view.y) * k, px = el.width / el.clientWidth, at = show === "cell" ? example : show === "break" ? picked : null, near = at === null || at < 0 ? [] : wiredTo(at);
      const mid = (i: number) => { const c = tile.cells[i]; return [X(c[2] + widthOf(c[0], c[1]) / 2), Y(c[3] + ROW_UM / 2)] as const; };
      g.fillStyle = FLOOR; g.fillRect(0, 0, el.width, el.height);
      tile.cells.forEach(([kind, drive, x, y], i) => {
        const box = [X(x), Y(y + ROW_UM), Math.max(1, widthOf(kind, drive) * k - px), Math.max(1, ROW_UM * k - px)] as const;
        const full = show === "run" || show === "kinds" || show === "break" ? true : show === "clock" ? clock.has(i) || !!CELLS[kind].ff : i === at || near.includes(i);
        g.globalAlpha = full ? 1 : 0.28; g.fillStyle = paintOf(kind, clock.has(i)); g.fillRect(...box);
        if (show === "run" && lit[i]) { g.fillStyle = `rgba(${GLOW},${lit[i] / 255})`; g.fillRect(...box); }
        if (i === at) { g.fillStyle = broken ? "#ff4d5e" : "#e8eaf6"; g.fillRect(...box); g.strokeStyle = g.fillStyle; g.lineWidth = 2 * px; g.strokeRect(box[0] - 4 * px, box[1] - 4 * px, box[2] + 8 * px, box[3] + 8 * px); }
        g.globalAlpha = 1;
      });
      const line = (a: number, b: number, colour: string) => { g.strokeStyle = colour; g.lineWidth = 1.2 * px; g.beginPath(); g.moveTo(...mid(a)); g.lineTo(...mid(b)); g.stroke(); };
      if (at !== null && at >= 0) for (const i of near) line(at, i, outsOf(i).some((x) => insOf(at).includes(x)) ? "#6cb8ff" : `rgb(${GLOW})`);
      if (show === "clock") for (const i of clock) for (const j of tile.cells.keys()) if (j !== i && insOf(j).some((x) => outsOf(i).includes(x))) line(i, j, "#d99c2b");
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [tile]);
  const click = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (show !== "break") return; const r = e.currentTarget.getBoundingClientRect(), k = TILE_UM / r.width, x = (e.clientX - r.left) * k, y = TILE_UM - (e.clientY - r.top) * k; let best = -1, close = 5;
    tile.cells.forEach((c, i) => { const d = Math.hypot(Math.max(c[2] - x, 0, x - c[2] - widthOf(c[0], c[1])), Math.max(c[3] - y, 0, y - c[3] - ROW_UM)); if (d < close) { close = d; best = i; } }); if (best >= 0) onPick(best);
  };
  return <canvas ref={canvas} onClick={click} role="img" aria-label={`The finished layout of the counter: ${tile.cells.length} logic cells at their real places`} className={`aspect-square w-full rounded-lg ${show === "break" ? "cursor-crosshair" : ""}`} />;
}

const Num = ({ children }: { children: ReactNode }) => <strong className="font-semibold tabular-nums text-bright">{children}</strong>;
const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-lg border border-rim bg-pit p-4 font-mono text-[13px] leading-[1.7] text-pale">{children}</pre>;

export default function HowItWorks({ tile, code }: { tile: Tile; code: string }) {
  const [at, setAt] = useState(0), [picked, setPicked] = useState<number | null>(null), [value, setValue] = useState<0 | 1>(0), steps = useRef<HTMLDivElement>(null), result = useRef<HTMLDivElement>(null);
  const clock = useMemo(() => treeOf(tile, "clk").cells, [tile]), registers = tile.cells.filter((c) => CELLS[c[0]].ff).length, example = tile.cells.find((c) => isExample(c[0]))!;
  const faults = useMemo(() => faultsOf(tile), [tile]);
  // What the whole comparison says about the cell you broke. Worked out here, in a few milliseconds.
  const good = useRef<{ given: Uint16Array; want: Uint8Array } | null>(null);
  const verdict = useMemo(() => {
    const f = faults.find((x) => x.cell === picked && x.value === value); if (!f) return null;
    const net = toNet(tile); if (!good.current) { const given = inputs(); good.current = { given, want: outputs(net, given) }; }
    const { given, want } = good.current, wrong = firstWrong(stuck(net, f), given, want); return wrong ? { ...wrong, want: want[wrong.cycle] } : "missed" as const;
  }, [faults, picked, value, tile]);

  useEffect(() => {
    const io = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) setAt(Number((e.target as HTMLElement).dataset.step)); }, { rootMargin: "-50% 0px -49% 0px" });
    steps.current?.querySelectorAll("[data-step]").forEach((e) => io.observe(e)); return () => io.disconnect();
  }, []);
  const roll = () => { const f = faults[Math.floor(Math.random() * faults.length)]; setPicked(f.cell); setValue(f.value); };
  const bits = (v: number, other?: number) => <span className="font-mono">{[7, 6, 5, 4, 3, 2, 1, 0].map((b) => <span key={b} className={other !== undefined && (v ^ other) >> b & 1 ? "text-danger" : ""}>{v >> b & 1}</span>)}</span>;

  const parts: { title: string; show: Show; caption: string; body: ReactNode }[] = [
    { title: "Nine lines of Verilog", show: "run", caption: "The counter, running. A cell lights when its output changes.", body: <>
      <Code>{code}</Code>
      <p>A counter that steps by whatever is on its inputs. We&apos;ll follow it from here to the chip beside it, because the same thing happens to every design that people put on.</p></> },
    { title: "Each gate becomes a real cell, with a real place", show: "kinds", caption: `${tile.cells.length - registers - clock.size} logic cells, ${registers} registers, ${clock.size} clock buffers.`, body: <>
      <p>Yosys turns the Verilog into gates. LibreLane, an open-source layout flow, picks cells for them from SkyWater&apos;s 130 nm library, finds each one a place in a square {TILE_UM} µm across, and draws the metal between them.</p>
      <p>That takes this counter under two minutes on one server. A layout only goes on if it passes the checks a factory asks for: the shapes follow the rules, the wires match the netlist, and the netlist still means the same as the gates did.</p></> },
    { title: "We read the finished chip, not the design", show: "cell", caption: `One ${example[0]} and what it's wired to.`, body: <>
      <p>From here on your Verilog is out of the picture. We take two files the layout ends with: a list of cells and wires, and the place of each cell. What a cell does comes from SkyWater&apos;s own description of it. The one picked out here is a <span className="font-mono text-bright">sky130_fd_sc_hd__{example[0]}_{example[1]}</span>:</p>
      <Code>{Object.entries(CELLS[example[0]].o).map(([o, f]) => `${o} = ${f}`).join("\n")}</Code>
      <p>Blue lines come from the cells that drive it, green ones go where its answer is needed. So a light on the chip isn&apos;t an effect. It&apos;s that cell&apos;s output, worked out from its neighbours&apos;.</p></> },
    { title: "The clock nearly ruined it", show: "clock", caption: "The clock buffers, and the registers they drive.", body: <>
      <p>One clock pin can&apos;t drive every register by itself, so the layout grows a tree of buffers to carry it. Simulate those buffers like any other cell and every register has a clock of its own, which rules out every shortcut.</p>
      <p>Our first version did that, and this counter managed about <Num>89,000</Num> clock cycles a second. Then we walked the tree backwards, saw that every branch is just the clock pin, and ran the registers on that: about <Num>9.7 million</Num>. The same step made our tiles 67 to 145 times faster.</p></> },
    { title: "Then the chip becomes a program", show: "run", caption: "The same cells, now as straight-line JavaScript.", body: <>
      <p>With one clock, each cell has to be worked out exactly once a cycle, in an order we can know beforehand. So we write that order down as code and let the browser compile it. This is three cells of the counter, as they really run:</p>
      <Code>{"const w7=w4|w5;\nconst w11=w9&w10;\nconst w19=w16&w17;"}</Code>
      <p>Our 12 tiles and this one, run one after another, make about <Num>247,000</Num> cycles a second between them. The chip page needs 60 at most, so the rest is room for more tiles. Two hundred of them, with 56,611 cells, still draw at 60 frames a second.</p>
      <p className="text-[14px] text-ghost">Measured on a laptop with an Intel i7-12650H: the cycles in Node 24, the frames in Chromium.</p></> },
    { title: "Would we notice if it were wrong?", show: "break", caption: picked === null ? "Click a cell to break it." : `Cell ${picked}: ${tile.cells[picked][0]}`, body: <>
      <p>Before a tile goes on, it runs beside the gates of its own Verilog for {n(CYCLES)} clock cycles with random inputs, and every output has to match. But a test that always passes proves nothing. So we tested the test.</p>
      <p>We took {FACTS.tiles} tiles and held the output of every cell at 0, then at 1, the way a flaw in a real chip would. Only the {FACTS.clock} cells that carry the clock were left out, because this test can&apos;t see them. That makes <Num>{n(FACTS.faults)}</Num> broken chips. The comparison noticed <Num>{n(FACTS.noticed)}</Num> of them, {(100 * FACTS.noticed / FACTS.faults).toFixed(1)}%, half within {FACTS.half} cycles. At first it was 97.4%: we reset the tiles too often for slow designs, like the prime finder, to get anywhere. Now we don&apos;t.</p>
      <p>Your turn. Click any cell, or let us pick one.</p>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Break a cell">
        <button type="button" className={BUTTON} onClick={roll}>Break one at random</button>
        <button type="button" className={BUTTON} aria-pressed={value === 0} onClick={() => setValue(0)}>Stuck at 0</button>
        <button type="button" className={BUTTON} aria-pressed={value === 1} onClick={() => setValue(1)}>Stuck at 1</button>
      </div>
      <div ref={result} role="status" data-testid="verdict" className="min-h-[84px] scroll-mt-[45svh] lg:scroll-mt-0 rounded-lg border border-rim bg-pit p-4 text-[15px]">
        {picked === null ? <span className="text-ghost">Nothing is broken yet.</span>
          : verdict === null ? <>That one belongs to the clock. The simulator runs registers on the clock pin itself, so this test can&apos;t see it. The layout&apos;s own checks have to.</>
          : verdict === "missed" ? <>Not noticed in {n(CYCLES)} cycles. Well found: that&apos;s one of the few that get past us.</>
          : <>Noticed in cycle <Num>{n(verdict.cycle)}</Num>. The output should be {bits(verdict.want)} and is {bits(verdict.got, verdict.want)}.</>}
      </div></> },
    { title: "What it isn't", show: "run", caption: "Your design could be the next tile.", body: <>
      <ul className="list-disc space-y-2 pl-5 marker:text-dim">
        <li>It has no delays. Every cell answers at once, where a real one takes a fraction of a nanosecond.</li>
        <li>Nobody has manufactured it. It&apos;s a layout that passes the checks, not a chip in a package.</li>
        <li>We can&apos;t say whether the {FACTS.faults - FACTS.noticed} faults we missed could ever show, or only that 20,000 cycles weren&apos;t enough.</li>
      </ul>
      <p>The rest is real, and there&apos;s room on it. You get a clock, a reset, 8 inputs, 8 outputs and up to 800 gates.</p>
      <p><Link href="/chip" className={LINK}>Put your design on the chip</Link></p></> },
  ];
  const now = parts[at];
  const breakSame = () => { setPicked(FILM.cell); setValue(FILM.value); result.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-10 font-display font-normal sm:px-6">
      <p className="text-[14px]"><Link href="/chip" className="text-info hover:underline">The Living Chip</Link></p>
      <div className="gap-14 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-center">
        <div>
          <h1 className="mt-1 max-w-[22ch] font-serif text-[36px] leading-tight sm:text-[46px]">From nine lines of Verilog to a chip you can watch</h1>
          <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-pale">The cells on the Living Chip are the ones in the finished layout, and your browser is simulating all of them. Here&apos;s how that works, what went wrong on the way, and how we know it&apos;s right.</p>
        </div>
        <figure className="mt-8 lg:mt-0">
          <video controls preload="none" playsInline poster="/film/one-broken-cell.jpg" aria-label="Film: One broken cell" className="aspect-video w-full rounded-lg border border-rim bg-void"><source src="/film/one-broken-cell.mp4" type="video/mp4" /></video>
          <figcaption className="mt-3 text-[14px] text-ghost">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><button type="button" className={BUTTON} onClick={breakSame}>Break the same cell yourself</button><span>One broken cell, 46 seconds</span></div>
            <details className="mt-2"><summary className="cursor-pointer hover:text-bright">What happens in the film</summary>
              <p className="mt-2 max-w-[62ch] leading-relaxed">A counter on the chip goes from 0 to 7, then says 0 where it should say 8. The camera follows the wrong answer back to a register, then a gate, then the one cell whose output is stuck at 1. After that we break the chip {n(FACTS.faults)} times. Our check catches {n(FACTS.noticed)}, and {FACTS.faults - FACTS.noticed} get past us. It ends on an empty place on the chip.</p></details>
            <p className="mt-2 text-[13px]">Music: <a href="https://ende.app" target="_blank" rel="noopener noreferrer" className={LINK}>Sascha Ende</a>, cut to length, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className={LINK}>CC BY 4.0</a></p>
          </figcaption>
        </figure>
      </div>
      <div className="mt-10 gap-14 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <figure className="sticky top-14 z-10 -mx-4 bg-void px-4 pb-3 pt-2 sm:-mx-6 sm:px-6 lg:order-2 lg:top-24 lg:mx-0 lg:self-start lg:p-0">
          <div className="mx-auto w-[min(34svh,100%)] lg:w-full"><Drawing tile={tile} show={now.show} picked={picked} onPick={setPicked} broken={picked !== null && verdict !== null} /></div>
          <figcaption className="mt-2 text-center text-[14px] text-ghost lg:text-left">{now.caption}</figcaption>
          <p className="mt-1 hidden flex-wrap gap-x-4 text-[13px] text-ghost lg:flex">{([[LOGIC, "logic"], [REGISTER, "registers"], [CLOCK, "clock tree"]] as const).map(([c, what]) => <span key={what} className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-4" style={{ background: c }} />{what}</span>)}</p>
        </figure>
        <div ref={steps} className="min-w-0">
          {parts.map((p, i) => (
            <section key={p.title} data-step={i} className="flex flex-col justify-center py-10 lg:min-h-[64svh]">
              <h2 className="max-w-[26ch] font-serif text-[26px] leading-tight text-bright">{p.title}</h2>
              <div className="mt-4 max-w-[62ch] space-y-4 text-[16px] leading-relaxed text-pale">{p.body}</div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
