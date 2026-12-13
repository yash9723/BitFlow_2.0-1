/**
 * app/achievements/page.tsx — the whole achievement catalogue (lib/achievements.ts) by group, with how rare each is
 * among learners who hold any, and which you have. Unlocks are stored by lib/achievements-server.ts.
 */
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { PixelIcon } from "@/components/pixel/PixelIcon";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { ACHIEVEMENTS, GROUPS, rarity } from "@/lib/achievements";
import { rarityPct } from "@/lib/achievements-server";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/achievements", "Achievements",
  "Every BitFlow achievement, from your first solve to the Graphene league, and how rare each one is.");

export default async function AchievementsPage() {
  const user = await getSessionUser();
  const [pct, mine] = await Promise.all([
    rarityPct().catch(() => ({} as Record<string, number>)),
    user ? prisma.userAchievement.findMany({ where: { userId: user.id }, select: { achievementId: true, earnedAt: true } }) : [],
  ]);
  const earnedAt = new Map(mine.map((m) => [m.achievementId, m.earnedAt]));

  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-5xl mx-auto px-6 pt-14 pb-20">
        <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Profile · achievements</p>
        <h1 className="mt-2 font-serif text-[36px] leading-tight">Achievements</h1>
        <p className="mt-3 text-[14px] text-pale max-w-[60ch]">
          {user
            ? <>You hold <span className="text-phosphor tabular-nums">{earnedAt.size}</span> of {ACHIEVEMENTS.length}. New ones are picked up when you open your dashboard.</>
            : <><Link href="/login?next=/achievements" className="text-info hover:underline">Sign in</Link> to see which ones you hold.</>}
          {" "}Rarity is the share of learners with any achievement who hold it.
        </p>

        {GROUPS.map((g) => (
          <section key={g} className="mt-10" aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="font-term text-[11px] uppercase tracking-[0.18em] text-ghost mb-3">{g}</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {ACHIEVEMENTS.filter((a) => a.group === g).map((a) => {
                const at = earnedAt.get(a.id);
                const p = pct[a.id] ?? 0;
                const secret = a.hidden && !at;
                return (
                  <li key={a.id} className={`flex gap-3 rounded-xl border p-3.5 ${at ? "border-phosphor/40 bg-phosphor/[0.06]" : "border-rim border-dashed"}`}>
                    <PixelIcon name={a.icon} size={28} className={at ? "" : "grayscale opacity-40"} />
                    <div className="min-w-0">
                      <p className={`text-[13px] font-semibold ${at ? "text-phosphor" : "text-pale"}`}>{secret ? "Hidden" : a.title}</p>
                      <p className="text-[11.5px] text-dim leading-snug">{secret ? "Keep going to find out." : a.description}</p>
                      <p className="mt-1 font-term text-[10.5px] text-ghost tabular-nums">
                        {p ? <>{rarity(p)} · {p < 0.1 ? "<0.1" : p.toFixed(p < 10 ? 1 : 0)}%</> : "No one yet"}
                        {at && <> · earned {at.toISOString().slice(0, 10)}</>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <SiteFooter />
    </main>
  );
}
