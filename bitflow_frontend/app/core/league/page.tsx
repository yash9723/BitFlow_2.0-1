/** app/core/league/page.tsx — the Core League: learners' RISC-V CPUs raced against each other (components/core/LeagueLab.tsx). Public. */
import Link from "next/link";
import LeagueLab from "@/components/core/LeagueLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { league } from "@/lib/core/league-server";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/core/league", "Core League", "Design a RISC-V processor in Verilog and race it against everyone else's on the same programs. Boards for the fastest, the smallest and the best balance.");

export default async function CoreLeaguePage() {
  const user = await getSessionUser();
  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">Core League</h1>
        <p className="mt-2 max-w-[62ch] text-[16px] text-pale">
          Design a RISC-V processor and race it against everyone else&apos;s, on the same programs. New here? <Link href="/core" className="text-info hover:underline">Play Snake on one</Link> first.
          Teaching? There&apos;s a <Link href="/core/teach" className="text-info hover:underline">six-week lab</Link>.
        </p>
        <LeagueLab first={await league(user?.id ?? null)} />
      </div>
      <SiteFooter />
    </main>
  );
}
