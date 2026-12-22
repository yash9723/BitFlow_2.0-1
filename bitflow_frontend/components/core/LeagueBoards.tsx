"use client";
/**
 * components/core/LeagueBoards.tsx — the Core League's three boards: everyone's (/core/league) or one class's
 * (/classes/[id]). BitFlow's own CPUs are lines across the board, not places on it.
 */
import { useMemo, useState } from "react";
import Podium from "@/components/rank/Podium";
import RankBoard, { type RankRow, type Zone } from "@/components/rank/RankBoard";
import type { Boards, League } from "@/lib/core/league-server";
import { BOARDS, type BoardId } from "@/lib/core/season";

export const num = (v: number, digits = 1) => v.toLocaleString("en-US", { maximumFractionDigits: digits });
/** "1 cycle an instruction", "1.89 cycles an instruction" */
export const pace = (cycles: number, steps: number) => { const n = num(cycles / steps, 2); return `${n} cycle${n === "1" ? "" : "s"} an instruction`; };
const shown = (id: BoardId, v: number) => (id === "area" || v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

export default function LeagueBoards({ boards, house, steps, mine, epoch, storageKey, empty, action }: {
  boards: Boards; house: League["house"]; steps: number;
  /** The viewer's latest entry, to race others against. */
  mine: string | null;
  epoch: string; storageKey: string; empty: string; action?: React.ReactNode;
}) {
  const [board, setBoard] = useState<BoardId>("time");
  const about = BOARDS.find((b) => b.id === board)!, rows = boards[board];
  const { podium, rest, everyone, zones } = useMemo(() => {
    const everyone: RankRow[] = rows.map((r) => ({
      key: r.key, rank: r.rank, name: r.name, you: r.you, profile: r.profile, avatar: r.avatar, photo: r.photo, move: null, value: shown(board, r.value),
      note: `${num(r.mhz)} MHz, ${pace(r.total, steps)}`, link: { href: `/core/race/${r.you ? "house-pipeline" : mine ?? "house-pipeline"}/${r.key}`, text: "Race" },
    }));
    const zones: Zone[] = house.map((h) => ({ after: rows.filter((r) => r.value < h[board]).length - 3, label: `Ahead of the ${h.name}`, tone: "up" as const }))
      .filter((z, i, all) => z.after > 0 && all.findIndex((o) => o.after === z.after) === i);
    return { everyone, podium: everyone.slice(0, 3).map((r, i) => ({ ...r, note: `${num(rows[i].mhz)} MHz` })), rest: everyone.slice(3), zones };
  }, [rows, board, house, steps, mine]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div role="group" aria-label="Board" className="flex flex-wrap gap-1.5">
          {BOARDS.map((b) => (
            <button key={b.id} type="button" aria-pressed={board === b.id} onClick={() => setBoard(b.id)}
                    className={`rounded-md px-3.5 py-1.5 text-[15px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${board === b.id ? "bg-phosphor/15 text-phosphor" : "text-ghost hover:text-bright"}`}>
              {b.name}
            </button>
          ))}
        </div>
        {action}
      </div>
      <p className="mt-3 text-[14px] text-ghost">{about.about} Less is better.</p>
      {everyone.length ? (
        <div className="mt-8">
          <Podium rows={podium} unit={about.unit} />
          {rest.length > 0 && <div className="mt-8"><RankBoard rows={rest} all={everyone} offset={podium.length} zones={zones} unit={about.unit} label={`${about.name}, places from ${rest[0].rank}`} storageKey={`${storageKey}_${board}`} epoch={epoch} /></div>}
        </div>
      ) : (
        <p className="mt-8 rounded-xl border border-dashed border-rim p-8 text-[15px] text-pale">{empty}</p>
      )}
    </>
  );
}
