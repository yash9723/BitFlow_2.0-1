/** app/chip/page.tsx — the Living Chip: one chip, a tile for every design, each running on its real cells (components/chip/ChipLab.tsx). Public. */
import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import ChipLab from "@/components/chip/ChipLab";
import { getSessionUser } from "@/lib/auth-utils";
import { isMinor } from "@/lib/privacy";
import { tileOnShow } from "@/lib/share-pictures";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
/** A link to one tile shows that tile. Its address has to be its own too, or a site that posts it shows the page at `url` instead. */
export async function generateMetadata({ searchParams }: { searchParams: { tile?: string } }): Promise<Metadata> {
  const t = typeof searchParams.tile === "string" ? await tileOnShow(searchParams.tile) : null;
  if (!t) return pageMeta("/chip", "The Living Chip", "One shared chip, laid out for real and running in your browser. Zoom from the whole chip to a single logic cell, and add a tile of your own.", "/share/chip");
  return { ...pageMeta(`/chip?tile=${encodeURIComponent(t.id)}`, `${t.name} on the Living Chip`, `A design by ${t.owner}: ${t.cells} real logic cells on SkyWater 130 nm, running in your browser. Press its inputs, or step it one clock cycle at a time.`, `/share/tile/${encodeURIComponent(t.id)}`), alternates: { canonical: "/chip" } };
}

export default async function ChipPage({ searchParams }: { searchParams: { tile?: string } }) {
  const user = await getSessionUser();
  return (
    <main className="relative min-h-screen bg-void text-bright">{/* relative: hidden labels stay inside, or they would stretch the page */}
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">The Living Chip</h1>
        <p className="mt-2 max-w-[64ch] text-[16px] text-pale">One chip, shared by everyone here. Each tile is somebody&apos;s Verilog, turned into a real layout and running as you watch. <Link href="/chip/how" className="text-info underline underline-offset-4 decoration-rim hover:text-bright">How it works</Link></p>
        <ChipLab signedIn={!!user} minor={!!user && isMinor(user)} first={typeof searchParams.tile === "string" ? searchParams.tile : null} />
      </div>
      <SiteFooter />
    </main>
  );
}
