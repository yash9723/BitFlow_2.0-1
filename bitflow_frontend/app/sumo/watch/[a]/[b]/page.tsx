/** app/sumo/watch/[a]/[b]/page.tsx — three bouts between two sumo robots. Public; the browser gets motor commands, never code or gates. */
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import WatchBouts from "@/components/sumo/WatchBouts";
import { getSessionUser } from "@/lib/auth-utils";
import { watch } from "@/lib/sumo/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gate Sumo bout", robots: { index: false } };

export default async function WatchPage({ params }: { params: { a: string; b: string } }) {
  const user = await getSessionUser(), w = params.a === params.b ? null : await watch(params.a, params.b, user?.id ?? null);
  if (!w) notFound();
  return (
    <main className="relative min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
        <p className="text-[14px]"><Link href="/sumo" className="text-info hover:underline">Gate Sumo</Link></p>
        <h1 className="mt-1 font-serif text-[32px] leading-tight">{w.a.name} against {w.b.name}</h1>
        <p className="mt-1 text-[14px] text-ghost">{w.a.weight.toLocaleString("en")} gates against {w.b.weight.toLocaleString("en")}.</p>
        <WatchBouts match={w} />
      </div>
      <SiteFooter />
    </main>
  );
}
