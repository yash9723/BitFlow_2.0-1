import SiteHeader from "@/components/SiteHeader";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/storm", "BitStorm: Verilog design-space explorer",
  "Sweep a Verilog design's parameters or architectures, test every variant, and see the Pareto front of gates, logic depth, Sky130 area, Fmax and power.");

export default function StormLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">{children}</main>
    </div>
  );
}
