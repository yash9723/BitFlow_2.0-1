"use client";
/** components/core/ClassRace.tsx — the Core League among one class's students (GET /api/classes/[id]/race), on the class page. */
import { useEffect, useState } from "react";
import Link from "next/link";
import LeagueBoards from "@/components/core/LeagueBoards";
import PixelLoader from "@/components/pixel/PixelLoader";
import type { ClassRace as Data } from "@/lib/core/league-server";

export default function ClassRace({ classId }: { classId: string }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(false);
  useEffect(() => { fetch(`/api/classes/${classId}/race`).then(async (r) => (r.ok ? setData(await r.json()) : setError(true))).catch(() => setError(true)); }, [classId]);
  if (error) return <p className="text-[13px] text-danger">Couldn&apos;t load the race.</p>;
  if (!data) return <PixelLoader label="Loading the race…" />;
  return (
    <LeagueBoards boards={data.boards} house={data.house} steps={data.steps} mine={data.mine} epoch={`${data.season}.${data.counts}`} storageKey={`bitflow_rank_class_${classId}`}
                  empty="Nobody in this class has entered a CPU this season yet."
                  action={<Link href="/core/league" className="text-[14px] text-info hover:underline">Everyone&apos;s boards</Link>} />
  );
}
