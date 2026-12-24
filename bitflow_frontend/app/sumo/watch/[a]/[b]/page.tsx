/** app/sumo/watch/[a]/[b]/page.tsx — three bouts between two sumo robots. Public; the browser gets motor commands, never code or gates. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ShareButtons from "@/components/ShareButtons";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import WatchBouts from "@/components/sumo/WatchBouts";
import { getSessionUser } from "@/lib/auth-utils";
import { pageMeta } from "@/lib/site";
import { watch } from "@/lib/sumo/server";

export const dynamic = "force-dynamic";
type Pair = { params: { a: string; b: string } };
const look = ({ a, b }: Pair["params"], viewer: string | null) => (a === b ? null : watch(a, b, viewer));
export async function generateMetadata({ params }: Pair): Promise<Metadata> {
  const w = await look(params, null), path = `${encodeURIComponent(params.a)}/${encodeURIComponent(params.b)}`;
  return w ? { ...pageMeta(`/sumo/watch/${path}`, `${w.a.name} against ${w.b.name}`, "Three bouts in Gate Sumo between two robots, each run by nothing but its own circuit. Watch them fight, then build one that beats them.", `/share/sumo/${path}`), robots: { index: false } } : { title: "Gate Sumo bout", robots: { index: false } };
}

export default async function WatchPage({ params }: Pair) {
  const user = await getSessionUser(), w = await look(params, user?.id ?? null);
  if (!w) notFound();
  return (
    <main className="relative min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
        <p className="text-[14px]"><Link href="/sumo" className="text-info hover:underline">Gate Sumo</Link></p>
        <h1 className="mt-1 font-serif text-[32px] leading-tight">{w.a.name} against {w.b.name}</h1>
        <p className="mt-1 text-[14px] text-ghost">{w.a.weight.toLocaleString("en")} gates against {w.b.weight.toLocaleString("en")}.</p>
        <WatchBouts match={w} />
        <ShareButtons className="mt-6" path={`/sumo/watch/${w.a.id}/${w.b.id}`} text={`${w.a.name} against ${w.b.name}: two robots, each run by a circuit`} />
      </div>
      <SiteFooter />
    </main>
  );
}
