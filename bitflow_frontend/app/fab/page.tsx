/** app/fab/page.tsx — /fab: a real chip made step by step, a wafer of them with dust on it, and eight cases to solve (components/fab). Public. */
import Link from "next/link";
import CaseList from "@/components/fab/CaseList";
import MakeIt from "@/components/fab/MakeIt";
import WaferLab from "@/components/fab/WaferLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { XP } from "@/lib/fab/case";
import { CASES } from "@/lib/fab/cases";
import chip from "@/lib/fab/chip.json";
import piece from "@/lib/fab/piece.json";
import type { Piece } from "@/lib/fab/piece";
import { RECIPE } from "@/lib/fab/recipe";
import type { Design } from "@/lib/fab/run";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const metadata = pageMeta("/fab", "Your own fab: watch a real chip being made", "A slice of a real chip, made step by step. Then dust falls on a wafer of them, and you find out why some copies don't work.", "/share/fab");
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

export default function FabPage() {
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Your own fab", "/fab"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3">Your own fab</h1>
          <p className="max-w-[60ch] text-body text-pretty text-pale">This is a piece of a real chip, a small processor laid out here. It&apos;s {Math.round(piece.h)} thousandths of a millimetre wide, and drawn to scale. Make it yourself, from a bare wafer. Drag it to turn it.</p>
        </div>
        <MakeIt piece={piece as unknown as Piece} />

        <section aria-labelledby="wafer" className="mt-24 border-t border-rim/60 pt-14">
          <h2 id="wafer" className="scroll-mt-24 font-pixel text-pixel-2 text-balance">Now make hundreds of them</h2>
          <p className="mb-10 mt-5 max-w-[68ch] text-body text-pretty text-pale">A wafer is 200 millimetres across and holds as many chips as fit. Dust falls on it while the wires are made, and some of the chips don&apos;t survive that. Each square is one chip, filled with copies of the processor. Every broken one is really simulated and tested.</p>
          <WaferLab design={chip as unknown as Design} />
        </section>

        <div className="mt-24 grid gap-x-16 gap-y-14 border-t border-rim/60 pt-14 lg:grid-cols-2">
          <section aria-labelledby="cases">
            <h2 id="cases" className="font-pixel text-pixel-2 text-balance">Which machine did it?</h2>
            <p className="mb-7 mt-5 max-w-[62ch] text-body text-pretty text-pale">Something went wrong, and all you have are the wafers and a log. Eight cases, solved the way a yield engineer solves them. Each gives {XP} XP if you&apos;re signed in.</p>
            <CaseList list={CASES.map(({ id, n, title }) => ({ id, n, title }))} />
          </section>
          <section aria-labelledby="real">
            <h2 id="real" className="font-pixel text-pixel-2 text-balance">How real is it?</h2>
            <div className="mt-6 max-w-[62ch] space-y-4 text-body text-pretty text-pale">
              <p>The layout is a finished one from our own chip tools. The heights come from <a href="https://skywater-pdk.readthedocs.io/en/main/rules/assumptions.html" className={LINK}>SkyWater&apos;s documents</a>, and the masks come in the order of <a href="https://skywater-pdk.readthedocs.io/en/main/rules/masks.html" className={LINK}>their own list</a>.</p>
              <p>We sliced 17 chips in 1,000 places and compared every layer with KLayout, a professional layout tool: 572,404 pieces, no difference. We did the same for 19,394 specks of dust.</p>
              <p>What&apos;s simpler here: a real factory takes several hundred steps for this, and we show {RECIPE.length}. We leave out cleaning, measuring and baking, and the masks this chip doesn&apos;t need. Edges are straight here, and round in reality.</p>
              <p>The colours are there to tell things apart. Titanium nitride really is golden, though, and wafers really do shimmer like that: their fine lines split light the way a CD does.</p>
              <p>Dust only hits the wires here, not the contacts or what&apos;s inside the cells. When two wires join, the lower value wins, which is the usual simple rule. How much dust a real factory has is a secret, so you choose it.</p>
              <p>Want your own chip in here? Lay one out in <Link href="/sandbox" className={LINK}>the Sandbox</Link> and press See it being made. Or take one along from <Link href="/live" className={LINK}>the live chip</Link>, for the wafers.</p>
            </div>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
