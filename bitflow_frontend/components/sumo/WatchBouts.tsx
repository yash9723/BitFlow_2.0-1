"use client";
/** components/sumo/WatchBouts.tsx — a match from the server (lib/sumo/server.ts watch) in the player. */
import { useMemo } from "react";
import type { Watched } from "@/lib/sumo/server";
import dynamic from "next/dynamic";
import type { Played } from "./BoutPlayer";

// The 3D ring is by far the biggest part of the page: it loads after the words are up.
const BoutPlayer = dynamic(() => import("./BoutPlayer"), { ssr: false, loading: () => <div className="h-[560px] rounded-xl border border-rim bg-pit/40" /> });

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export default function WatchBouts({ match }: { match: Watched }) {
  const bouts = useMemo<Played[]>(() => match.bouts.map((b) => ({ start: b.start, ending: b.ending, tapes: [bytes(b.tapes[0]), bytes(b.tapes[1])] })), [match]);
  return <div className="mt-6"><BoutPlayer a={match.a} b={match.b} bouts={bouts} autoPlay /></div>;
}
