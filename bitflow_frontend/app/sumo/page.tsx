/** app/sumo/page.tsx — Gate Sumo: robots driven by learners' Verilog push each other out of a ring (components/sumo/SumoLab.tsx). Public. */
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SumoLab from "@/components/sumo/SumoLab";
import { getSessionUser } from "@/lib/auth-utils";
import { pageMeta } from "@/lib/site";
import { standings } from "@/lib/sumo/server";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/sumo", "Gate Sumo", "Write a robot's brain in ten lines of Verilog and push the other robot out of the ring. Three weight classes, counted in logic gates.", "/share/sumo/house-yokozuna/house-understudy");

export default async function SumoPage() {
  const user = await getSessionUser();
  return (
    <main className="relative min-h-screen bg-void text-bright">{/* relative: hidden labels stay inside, or they would stretch the page */}
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">Gate Sumo</h1>
        <p className="mt-2 max-w-[64ch] text-[16px] text-pale">
          Two robots, one ring. Your Verilog is the brain: it feels the edge, sees the other robot and drives two wheels. Ten lines are enough for a first win, and our strongest robot has only 79 gates.
        </p>
        <SumoLab first={await standings(user?.id ?? null)} signedIn={!!user} />
      </div>
      <SiteFooter />
    </main>
  );
}
