"use client";
/** components/dashboard/InviteCard.tsx — the dashboard's invite link (GET /api/invites, lib/invites.ts). Adults only. */
import { useEffect, useState, type ReactNode } from "react";
import ShareButtons from "@/components/ShareButtons";

type Invites = { allowed: boolean; path?: string; xp?: number; max?: number; joined?: number; solved?: number };

/** From a week on, the share says so: a streak is the brag worth posting. */
const STREAK_TO_SHARE = 7;

export default function InviteCard({ title, streak = 0 }: { title: ReactNode; streak?: number }) {
  const [d, setD] = useState<Invites | null>(null);
  useEffect(() => { fetch("/api/invites").then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, []);
  if (!d?.allowed || !d.path) return null;
  return (
    <section>
    {title}
    <div className="font-term text-[12px] text-dim space-y-3">
      <p>
        Bring a friend who&apos;s learning hardware. You get <span className="text-phosphor">{d.xp} XP</span> when someone who joins with your link
        solves their first problem (up to {d.max} people).
      </p>
      <p className="text-bright">
        {d.joined ? `${d.joined} joined with your link, ${d.solved} solved a problem.` : "Nobody has joined with your link yet."}
      </p>
      <ShareButtons path={d.path} text={streak >= STREAK_TO_SHARE
        ? `${streak} days in a row learning Verilog and chip design on BitFlow. Join me:`
        : "I'm learning Verilog and chip design on BitFlow. Join me:"} />
    </div>
    </section>
  );
}
