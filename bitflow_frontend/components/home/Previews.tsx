"use client";
/** components/home/Previews.tsx — the landing page's running previews, loaded by HomePage.tsx when they're about to scroll into view (WhenNear.tsx). */
import { useEffect, useMemo, useState } from "react";
import BoutPlayer, { type Played } from "@/components/sumo/BoutPlayer";
import WaveView from "@/components/wave/WaveView";
import { HOUSE } from "@/lib/sumo/house";
import { STARTS } from "@/lib/sumo/ring";
import { fight, robotFrom, unpackNet } from "@/lib/sumo/robot";
import type { Puzzle } from "@/lib/wave/game";

const CARD = [["quicksilver", "bulldozer"], ["yokozuna", "understudy"], ["clockwork", "sidewinder"]];
/** BitFlow's robots, match after match, worked out here from their gates. */
export function SumoPreview() {
  const [n, setN] = useState(0);
  const { a, b, bouts } = useMemo(() => {
    const [a, b] = CARD[n % CARD.length].map((id) => { const h = HOUSE.find((x) => x.id === `house-${id}`)!, r = robotFrom(unpackNet(h.net)); if (!r.ok) throw new Error(r.error); return { name: h.name, owner: `${h.gates} gates`, colour: h.colour, robot: r.robot }; });
    return { a, b, bouts: STARTS.map((_, start): Played => { const f = fight(start, a.robot, b.robot); return { start, ending: f.ending, tapes: f.tapes }; }) };
  }, [n]);
  return <div data-theme="dark" className="rounded-xl bg-void text-bright">{/* dark in either theme: the robots' colours are picked for it */}<BoutPlayer a={a} b={b} bouts={bouts} autoPlay bare onDone={() => setN(n + 1)} /></div>;
}

/** Today's puzzle, as far as anyone gets to see it. */
export function WavePreview() {
  const [p, setP] = useState<Puzzle | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { fetch("/api/wave").then((r) => (r.ok ? r.json() : Promise.reject())).then(setP).catch(() => setFailed(true)); }, []);
  return <div className="grid min-h-[230px] items-center lg:min-h-[292px] rounded-xl border border-rim bg-pit/40 p-4 sm:p-6">{p ? <WaveView p={p} y={p.shown} /> : <p className="text-center text-small text-ghost">{failed ? "Today's wave didn't load." : "Loading today's wave…"}</p>}</div>;
}
