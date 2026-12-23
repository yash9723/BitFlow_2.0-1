"use client";
/** components/sumo/WatchBouts.tsx — a match from the server (lib/sumo/server.ts watch) in the player. */
import { useMemo } from "react";
import type { Watched } from "@/lib/sumo/server";
import BoutPlayer, { type Played } from "./BoutPlayer";

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export default function WatchBouts({ match }: { match: Watched }) {
  const bouts = useMemo<Played[]>(() => match.bouts.map((b) => ({ start: b.start, ending: b.ending, tapes: [bytes(b.tapes[0]), bytes(b.tapes[1])] })), [match]);
  return <div className="mt-6"><BoutPlayer a={match.a} b={match.b} bouts={bouts} autoPlay /></div>;
}
