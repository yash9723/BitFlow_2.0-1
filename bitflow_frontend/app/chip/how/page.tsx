/** app/chip/how/page.tsx — how a design gets from Verilog to a running tile, following one all the way (components/chip/HowItWorks.tsx). Public. */
import HowItWorks from "@/components/chip/HowItWorks";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { HOME_TILES } from "@/lib/chip/home";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/chip/how", "How the Living Chip works", "One small design, from its Verilog to the finished layout running in your browser: what we read, what nearly ruined it, and every cell broken twice to see if we'd notice.", "/share/chip");

export default function HowPage() {
  const { tile, code } = HOME_TILES[0];
  return (
    <main className="relative min-h-screen bg-void text-bright">
      <SiteHeader />
      <HowItWorks tile={tile} code={code} />
      <SiteFooter />
    </main>
  );
}
