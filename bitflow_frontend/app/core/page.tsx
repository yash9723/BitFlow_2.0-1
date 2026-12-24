/** app/core/page.tsx — Boot your CPU: programs running on a RISC-V processor that learners replace with their own (components/core/CoreLab.tsx). Public. */
import Link from "next/link";
import CoreLab from "@/components/core/CoreLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/core", "Boot your CPU", "Play Snake on a RISC-V processor in your browser, then replace it part by part with the hardware you design in Verilog.", "/share/core");

export default function CorePage() {
  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">Boot your CPU</h1>
        <p className="mb-9 mt-2 max-w-[62ch] text-[16px] text-pale">
          These programs run on a RISC-V processor. It starts out as software. Every step you solve in the RISC-V track swaps
          a piece of your own hardware into it, until the whole machine is yours. Then race it in
          the <Link href="/core/league" className="text-info hover:underline">Core League</Link>.
        </p>
        <CoreLab />
      </div>
      <SiteFooter />
    </main>
  );
}
