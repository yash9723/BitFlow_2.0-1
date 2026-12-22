/** app/core/race/[a]/[b]/page.tsx — two Core League CPUs racing side by side (components/core/RaceTrack.tsx). Public; never shows their code. */
import Link from "next/link";
import { notFound } from "next/navigation";
import RaceTrack from "@/components/core/RaceTrack";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { racer } from "@/lib/core/league-server";
import { counting, programsOf } from "@/lib/core/season";

export const dynamic = "force-dynamic";
export const metadata = { title: "Race", robots: { index: false } };

export default async function RacePage({ params }: { params: { a: string; b: string } }) {
  const user = await getSessionUser(), [a, b] = await Promise.all([racer(params.a, user?.id ?? null), racer(params.b, user?.id ?? null)]);
  if (!a || !b) notFound();
  // Programs both were timed on and that count already, in the season's order.
  const season = a.house ? b.season : a.season, programs = programsOf(season).slice(0, counting(season)).filter((p) => a.cycles[p.id] && b.cycles[p.id]);
  if (!programs.length) notFound();
  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
        <p className="text-[14px]"><Link href="/core/league" className="text-info hover:underline">Core League</Link></p>
        <h1 className="mt-1 font-serif text-[32px] leading-tight">{a.name} against {b.name}</h1>
        <RaceTrack a={a} b={b} programs={programs} />
      </div>
      <SiteFooter />
    </main>
  );
}
