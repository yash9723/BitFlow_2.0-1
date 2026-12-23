"use client";
/**
 * components/sumo/SumoLab.tsx — /sumo: write a robot, fight BitFlow's own right here in the browser, enter it, and see who
 * leads each weight class. Practice runs the same gates and the same ring as the server; only the server's results count.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import CountUp from "@/components/rank/CountUp";
import Podium from "@/components/rank/Podium";
import RankBoard, { type RankRow } from "@/components/rank/RankBoard";
import { ordinal } from "@/lib/leagues";
import { HOUSE, type House } from "@/lib/sumo/house";
import { POINTS, STARTS, type Ending } from "@/lib/sumo/ring";
import { CLASSES, FF_WEIGHT, PORTS, STARTER, fight, robotFrom, startProblem, unpackNet, type ClassId, type Robot } from "@/lib/sumo/robot";
import type { Entered, Standings } from "@/lib/sumo/server";
import { synthesizeDesign } from "@/lib/synth/client";
import type { Played, Side } from "./BoutPlayer";

const Editor = dynamic(() => import("@/components/Editor"), { ssr: false, loading: () => <div className="h-full bg-pit" /> });
const BoutPlayer = dynamic(() => import("./BoutPlayer"), { ssr: false, loading: () => <div className="h-[560px] rounded-xl border border-rim bg-pit/40" /> });

const DRAFT = "bitflow_sumo_robot", YOU = "#2bff88";
const gates = (n: number) => `${n.toLocaleString("en")} gate${n === 1 ? "" : "s"}`;
const made = new Map<string, Robot>();
const houseRobot = (h: House): Robot => { let r = made.get(h.id); if (!r) { const m = robotFrom(unpackNet(h.net)); if (!m.ok) throw new Error(m.error); made.set(h.id, r = m.robot); } return r; };
const three = (a: Robot, b: Robot): Played[] => STARTS.map((_, start) => { const r = fight(start, a, b); return { start, ending: r.ending, tapes: r.tapes }; });
const points = (endings: readonly Ending[]) => endings.reduce((n, e) => n + POINTS[e], 0);
const house = (id: string) => HOUSE.find((h) => h.id === id)!;
const side = (h: House): Side => ({ name: h.name, owner: "BitFlow", colour: h.colour });

interface Match { a: Side; b: Side; bouts: Played[]; auto: boolean }

export default function SumoLab({ first, signedIn }: { first: Standings; signedIn: boolean }) {
  const [data, setData] = useState(first), [code, setCode] = useState(STARTER), [foe, setFoe] = useState("house-pushover");
  const [busy, setBusy] = useState<"fight" | "enter" | null>(null), [error, setError] = useState<string | null>(null), [mine, setMine] = useState<{ robot: Robot; code: string } | null>(null);
  const [match, setMatch] = useState<Match | null>(null), [kind, setKind] = useState<ClassId | "">(""), [entered, setEntered] = useState<Extract<Entered, { ok: true }> | null>(null), [board, setBoard] = useState<ClassId>("feather");
  const player = useRef<HTMLDivElement>(null), answer = useRef<HTMLDivElement>(null);

  useEffect(() => { try { const d = localStorage.getItem(DRAFT); if (d) setCode(d); } catch { /* storage is off */ } }, []);
  // Something to look at first: BitFlow's own, worked out here.
  useEffect(() => { const a = house("house-yokozuna"), b = house("house-clockwork"); setMatch({ a: side(a), b: side(b), bouts: three(houseRobot(a), houseRobot(b)), auto: true }); }, []);
  const edit = (v: string) => { setCode(v); setEntered(null); try { localStorage.setItem(DRAFT, v); } catch { /* storage is off */ } };

  /** The code as a robot, or null with the reason shown. */
  const build = useCallback(async (): Promise<Robot | null> => {
    if (mine?.code === code) return mine.robot;
    setError(null);
    const early = startProblem(code); if (early) { setError(early); return null; }
    const net = await synthesizeDesign("gates", code); if (!net?.ok) { setError(String(net?.error ?? "The robot doesn't synthesise.")); return null; }
    const r = robotFrom({ ports: net.ports, cells: net.cells }); if (!r.ok) { setError(r.error); return null; }
    setMine({ robot: r.robot, code }); return r.robot;
  }, [code, mine]);
  const go = async (id = foe) => {
    setFoe(id); setBusy("fight");
    try {
      const r = await build(); if (!r) return;
      const h = house(id); setMatch({ a: { name: "Your robot", owner: "You", colour: YOU }, b: side(h), bouts: three(r, houseRobot(h)), auto: true });
      requestAnimationFrame(() => player.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } finally { setBusy(null); }
  };
  const enter = async () => {
    setBusy("enter"); setError(null); setEntered(null);
    try {
      const early = startProblem(code); if (early) { setError(early); return; }
      const r = await fetch("/api/sumo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, ...(kind ? { kind } : {}) }) }).then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => ({})) })).catch(() => null);
      const out = r?.ok ? r.body as Entered : { ok: false as const, message: r?.body?.error ?? "No answer. Check your connection and try again." };
      if (!out.ok) { setError(out.message); return; }
      setEntered(out); setBoard(out.kind);
      const d = await fetch("/api/sumo").then((x) => (x.ok ? x.json() : null)).catch(() => null); if (d) setData(d);
      requestAnimationFrame(() => answer.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } finally { setBusy(null); }
  };

  const weight = mine?.code === code ? mine.robot : null, shown = data.classes.find((c) => c.id === board)!, my = data.mine.find((m) => m.kind === board), about = CLASSES.find((c) => c.id === board)!;
  const rows = useMemo<RankRow[]>(() => shown.rows.map((r) => ({
    key: r.id, rank: r.rank, name: r.owner, you: r.you, profile: r.profile, avatar: r.avatar, photo: r.photo, move: null, value: r.score,
    note: `${r.name}, ${gates(r.weight)}, ${r.won} won, ${r.lost} lost`, link: r.you ? { href: `/sumo/watch/${r.id}/${HOUSE.find((h) => h.kind === board)!.id}`, text: "Watch" } : { href: `/sumo/watch/${r.id}/${my?.id ?? HOUSE.find((h) => h.kind === board)!.id}`, text: my ? "Watch it against yours" : "Watch" },
  })), [shown, my, board]);
  const got = match && match.a.owner === "You" ? points(match.bouts.map((b) => b.ending)) : null;

  const btn = "rounded-md border border-rim px-3.5 py-2 text-[14px] text-pale transition-colors hover:text-bright hover:border-ghost disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
  const main = "rounded-md bg-phosphor px-4 py-2 text-[14px] font-semibold text-void transition-colors hover:bg-phosphor/85 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
  const pick = "rounded-md border border-rim bg-pit px-2.5 py-2 text-[14px] text-pale focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
  const cell = "py-2.5 pl-5 text-right tabular-nums";

  return (
    <>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-label="Your robot" className="flex min-w-0 flex-col">
          <div className="h-[430px] overflow-hidden rounded-xl border border-rim lg:h-[480px]"><Editor value={code} onChange={edit} language="verilog" lint /></div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={main} disabled={!!busy || !code.trim()} onClick={() => go()}>{busy === "fight" ? "Building your robot…" : "Fight"}</button>
            <label htmlFor="foe" className="sr-only">Who to fight</label>
            <select id="foe" className={pick} value={foe} onChange={(e) => setFoe(e.target.value)}>
              {CLASSES.map((c) => <optgroup key={c.id} label={c.name}>{HOUSE.filter((h) => h.kind === c.id).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</optgroup>)}
            </select>
            {code !== STARTER && <button type="button" className={btn} onClick={() => edit(STARTER)}>Start over</button>}
            {weight && <p className="text-[13px] text-ghost">About {gates(weight.weight)}: {CLASSES.find((c) => c.id === weight.kind)!.name}.</p>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-rim/60 pt-3">
            {signedIn ? <>
              <button type="button" className={btn} disabled={!!busy || !code.trim()} onClick={enter}>{busy === "enter" ? "Weighing and matching…" : "Enter the ring"}</button>
              <label htmlFor="kind" className="text-[13px] text-ghost">in</label>
              <select id="kind" className={pick} value={kind} onChange={(e) => setKind(e.target.value as ClassId | "")}>
                <option value="">the lightest class it fits</option>
                {CLASSES.map((c) => <option key={c.id} value={c.id} disabled={!!weight && weight.weight > c.limit}>{c.name}, up to {c.limit.toLocaleString("en")} gates</option>)}
              </select>
            </> : <p className="text-[14px] text-ghost"><Link href="/login?next=/sumo" className="text-info hover:underline">Sign in</Link> to enter it against everyone else&apos;s. Practice needs no account.</p>}
          </div>
          <div ref={answer} role="status" className="text-[15px]">
            {error && <p className="mt-3 whitespace-pre-wrap break-words rounded-lg border border-danger/40 bg-danger/5 p-3 text-[14px] text-pale">{error}</p>}
            {entered && <div className="mt-3 rounded-lg border border-phosphor/40 bg-phosphor/5 p-4">
              <p className="text-[17px] font-semibold text-bright">{entered.again ? "You've already entered this one." : entered.rank ? `${ordinal(entered.rank)} of ${entered.of} in ${CLASSES.find((c) => c.id === entered.kind)!.name}` : "It's in the ring."}</p>
              <p className="mt-1 text-[14px] text-pale">It weighs {gates(entered.weight)}: {gates(entered.gates)} and {entered.ffs} flip-flop{entered.ffs === 1 ? "" : "s"}. Against BitFlow&apos;s own it took {points(Object.values(entered.house).join("").split("") as Ending[])} of {Object.keys(entered.house).length * 9} points.</p>
            </div>}
          </div>
        </section>

        <section ref={player} aria-label="The ring" className="min-w-0 scroll-mt-20">
          {match ? <BoutPlayer a={match.a} b={match.b} bouts={match.bouts} autoPlay={match.auto} /> : <div className="h-[560px] rounded-xl border border-rim bg-pit/40" />}
          {got !== null && <p className="mt-3 text-[14px] text-pale">You take <span className="font-semibold text-bright">{got} of 9 points</span> against {match!.b.name}. {got === 9 ? "Clean sweep: try someone stronger." : got === 0 ? "Slow it down to ¼× and watch your lamps: what does it miss?" : ""}</p>}
        </section>
      </div>

      <section aria-labelledby="ports" className="mt-14 grid gap-x-12 gap-y-8 lg:grid-cols-2">
        <div>
          <h2 id="ports" className="font-serif text-[22px]">What your robot knows</h2>
          <table className="mt-3 w-full text-[14px]"><tbody>
            {PORTS.map((p) => <tr key={p.name} className="border-b border-rim/50 align-top"><th scope="row" className="whitespace-nowrap py-2 pr-4 text-left font-mono text-[13px] font-normal text-phosphor">{p.name}{p.width > 1 && <span className="text-ghost">[{p.width - 1}:0]</span>}</th><td className="py-2 text-pale">{p.what}</td></tr>)}
          </tbody></table>
          <p className="mt-3 text-[13px] text-ghost">Leave out any input you don&apos;t use. Registers start at 0.</p>
        </div>
        <div>
          <h2 className="font-serif text-[22px]">How a match works</h2>
          <ul className="mt-3 space-y-2.5 text-[14px] text-pale">
            <li>Three bouts of 30 seconds: face to face, back to back and side on. Both robots start the same way round the middle, so no side is better.</li>
            <li>3 points for pushing the other robot out. If time runs out, 1 point for being nearer the middle.</li>
            <li>Two robots pushing head on hold each other. One that isn&apos;t pushing back gets moved.</li>
            <li>A robot weighs its logic gates, plus {FF_WEIGHT} for each flip-flop. {CLASSES.map((c) => `${c.name} goes up to ${c.limit.toLocaleString("en")}`).join(", ")}. You can fight in a heavier class than you need, never a lighter one.</li>
            <li>Everything is whole numbers, so a match always ends the same way, here and on the server.</li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="standings" className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 id="standings" className="font-serif text-[22px]">Standings</h2>
          <div role="group" aria-label="Weight class" className="flex flex-wrap gap-1.5">
            {CLASSES.map((c) => <button key={c.id} type="button" aria-pressed={board === c.id} onClick={() => setBoard(c.id)} className={`rounded-md px-3.5 py-1.5 text-[15px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${board === c.id ? "bg-phosphor/15 text-phosphor" : "text-ghost hover:text-bright"}`}>{c.name} <span className="tabular-nums opacity-70">{data.classes.find((x) => x.id === c.id)!.robots}</span></button>)}
          </div>
        </div>
        <p className="mt-2 text-[14px] text-ghost">{about.about} The score is the share of all possible points, against every other robot here and BitFlow&apos;s own.</p>
        {rows.length ? <div className="mt-8">
          <Podium rows={rows.slice(0, 3).map((r, i) => ({ ...r, note: `${shown.rows[i].name}, ${gates(shown.rows[i].weight)}` }))} unit="%" />
          {rows.length > 3 && <div className="mt-8"><RankBoard rows={rows.slice(3)} all={rows} offset={3} unit="%" label={`${about.name}, places from 4`} storageKey={`bitflow_rank_sumo_${board}`} /></div>}
        </div> : <p className="mt-6 rounded-xl border border-dashed border-rim p-8 text-[15px] text-pale">Nobody has entered {about.name} yet. The first robot in takes the top spot.</p>}
      </section>

      <section aria-labelledby="house" className="mt-14">
        <h2 id="house" className="font-serif text-[22px]">Robots to beat</h2>
        <p className="mt-1 text-[14px] text-ghost">BitFlow&apos;s own. They count in everyone&apos;s score and hold no places.</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-[14px]">
          <thead className="border-b border-rim text-[13px] text-ghost"><tr><th scope="col" className="py-2 pr-4 text-left font-normal">Robot</th><th scope="col" className={`${cell} font-normal`}>Class</th><th scope="col" className={`${cell} font-normal`}>Gates</th><th scope="col" className={`${cell} font-normal`}>Flip-flops</th><th scope="col" className={cell}><span className="sr-only">Fight</span></th></tr></thead>
          <tbody>{HOUSE.map((h) => <tr key={h.id} className="border-b border-rim/50">
            <th scope="row" className="py-2.5 pr-4 text-left font-normal"><span className="font-semibold" style={{ color: h.colour }}>{h.name}</span><span className="block text-[13px] text-ghost">{h.about}</span></th>
            <td className={cell}>{CLASSES.find((c) => c.id === h.kind)!.name}</td><td className={cell}>{h.gates}</td><td className={cell}>{h.ffs}</td>
            <td className={cell}><button type="button" className="text-info hover:underline disabled:opacity-50" disabled={!!busy} onClick={() => go(h.id)}>Fight it</button></td>
          </tr>)}</tbody>
        </table></div>
      </section>

      {data.mine.length > 0 && <section aria-labelledby="mine" className="mt-14">
        <h2 id="mine" className="font-serif text-[22px]">Your robots</h2>
        <p className="mt-1 text-[14px] text-ghost">One in each class. A new one takes the old one&apos;s place. Only you can see their code.</p>
        <ul className="mt-3">{data.mine.map((m) => (
          <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rim/50 py-2.5 text-[14px]">
            <span><span className="font-semibold" style={{ color: m.colour }}>{m.name}</span> <span className="text-ghost">{CLASSES.find((c) => c.id === m.kind)!.name}, {gates(m.weight)}</span></span>
            <span className="tabular-nums text-pale">{m.rank ? <>{ordinal(m.rank)}, <CountUp to={m.score} />%</> : "Not ranked"}</span>
            <span className="flex gap-4"><button type="button" className="text-info hover:underline" onClick={() => { edit(m.code); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit its code</button><Link className="text-info hover:underline" href={`/sumo/watch/${m.id}/${HOUSE.find((h) => h.kind === m.kind)!.id}`}>Watch</Link></span>
          </li>))}
        </ul>
      </section>}
    </>
  );
}
