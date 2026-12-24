/** app/core/race/[a]/[b]/page.tsx — two Core League CPUs racing side by side (components/core/RaceTrack.tsx). Public; never shows their code. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import RaceTrack from "@/components/core/RaceTrack";
import ShareButtons from "@/components/ShareButtons";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { racer } from "@/lib/core/league-server";
import { counting, programsOf } from "@/lib/core/season";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
type Pair = { params: { a: string; b: string } };
export async function generateMetadata({ params }: Pair): Promise<Metadata> {
  const [a, b] = await Promise.all([racer(params.a, null), racer(params.b, null)]), path = `${encodeURIComponent(params.a)}/${encodeURIComponent(params.b)}`;
  return a && b ? { ...pageMeta(`/core/race/${path}`, `${a.name} against ${b.name}`, "Two RISC-V processors run the same programs, side by side, at the speed their gates allow. Watch the race, then enter your own.", `/share/race/${path}`), robots: { index: false } } : { title: "Race", robots: { index: false } };
}

export default async function RacePage({ params }: Pair) {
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
        <ShareButtons className="mt-8" path={`/core/race/${a.id}/${b.id}`} text={`${a.name} against ${b.name}: two RISC-V processors, one race`} />
      </div>
      <SiteFooter />
    </main>
  );
}
