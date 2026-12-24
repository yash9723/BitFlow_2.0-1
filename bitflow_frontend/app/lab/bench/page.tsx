/** app/lab/bench/page.tsx — a bench of your own: parts, wires and your Verilog (components/lab/LabBench.tsx). Public; saving needs an account. */
import type { Metadata } from "next";
import Link from "next/link";
import LabBench from "@/components/lab/LabBench";
import { SITE_URL, breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

const DESCRIPTION = "Wire a video screen, a speaker, a robot, a keypad or an LED matrix to your own Verilog on a 3D workbench. Your design becomes real gates in the browser and drives every part, with a logic analyser to clip on.";
export const metadata: Metadata = pageMeta("/lab/bench", "The Bench: wire up your own FPGA projects", DESCRIPTION, "/home/bench-share.jpg");

export default function BenchPage() {
  return (
    <div className="space-y-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", "@type": "WebApplication", name: "BitFlow Bench", description: DESCRIPTION, url: `${SITE_URL}/lab/bench`, applicationCategory: "EducationalApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: 0, priceCurrency: "INR" } }) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Board Lab", "/lab"], ["The Bench", "/lab/bench"]])) }} />
      <nav aria-label="Breadcrumb" className="font-mono text-[11px] text-dim"><Link href="/lab" className="hover:text-bright">Board Lab</Link> <span aria-hidden>/</span> The Bench</nav>
      <header className="space-y-2 max-w-3xl">
        <h1 className="font-serif text-[26px] sm:text-[30px] text-bright leading-tight">The Bench</h1>
        <p className="text-[14px] text-ghost leading-relaxed">A table, a box of parts and your Verilog. Put a screen, a speaker or a robot on the bench, wire it to your ports, and press run. Every pixel, note and turn of a wheel comes from your own gates.</p>
      </header>
      <LabBench />
    </div>
  );
}
