/** app/chip/page.tsx — the Living Chip: one chip, a tile for every design, each running on its real cells (components/chip/ChipLab.tsx). Public. */
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import ChipLab from "@/components/chip/ChipLab";
import { getSessionUser } from "@/lib/auth-utils";
import { isMinor } from "@/lib/privacy";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/chip", "The Living Chip", "One shared chip, laid out for real and running in your browser. Zoom from the whole chip to a single logic cell, and add a tile of your own.");

export default async function ChipPage({ searchParams }: { searchParams: { tile?: string } }) {
  const user = await getSessionUser();
  return (
    <main className="relative min-h-screen bg-void text-bright">{/* relative: hidden labels stay inside, or they would stretch the page */}
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">The Living Chip</h1>
        <p className="mt-2 max-w-[64ch] text-[16px] text-pale">One chip, shared by everyone here. Each tile is somebody&apos;s Verilog, turned into a real layout and running as you watch.</p>
        <ChipLab signedIn={!!user} minor={!!user && isMinor(user)} first={typeof searchParams.tile === "string" ? searchParams.tile : null} />
      </div>
      <SiteFooter />
    </main>
  );
}
