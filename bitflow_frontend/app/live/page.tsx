/** app/live/page.tsx — the live chip: type Verilog, and a chip lays itself out beside it and runs (components/live/LiveLab.tsx). Public, with a short trial for visitors. */
import Link from "next/link";
import LiveLab from "@/components/live/LiveLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { METAL } from "@/lib/live/draw";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/live", "The live chip: type Verilog and watch it become a chip", "Type Verilog and a chip lays itself out beside it: real SkyWater cells, wired up and running in your browser, a moment after every change.", "/share/live");
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const swatch = (c: string) => <span aria-hidden className="mr-2 inline-block h-2.5 w-5 align-middle" style={{ background: c }} />;

export default async function LivePage() {
  const member = !!(await getSessionUser());
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3">Type Verilog, get a chip</h1>
          <p className="max-w-[56ch] text-body text-pretty text-pale">Change a line, and its cells find their places, get wired up and start running. It all happens in your browser, on the real cells of SkyWater&apos;s 130 nm process.</p>
        </div>
        <LiveLab member={member} />
        <div className="mt-20 grid gap-x-14 gap-y-12 border-t border-rim/60 pt-14 md:grid-cols-2">
          <section>
            <h2 className="font-pixel text-pixel-2">What you&apos;re looking at</h2>
            <ul className="mt-6 max-w-[60ch] space-y-3 text-body text-pale">
              <li>{swatch("#1b4c2d")}<strong className="font-semibold text-bright">Logic cells.</strong> Each one is a real gate from SkyWater&apos;s library, at its real width.</li>
              <li>{swatch("#22496f")}<strong className="font-semibold text-bright">Registers.</strong> They hold a bit from one clock tick to the next.</li>
              <li>{METAL.map((c) => <span key={c} aria-hidden className="mr-1 inline-block h-[3px] w-4 align-middle" style={{ background: c }} />)} <strong className="font-semibold text-bright">Wires.</strong> Four layers of metal, one above the other. Wires cross by changing layer.</li>
              <li>{swatch("#5cff94")}<strong className="font-semibold text-bright">A flash.</strong> That cell&apos;s output just changed. The outputs you see are worked out by these cells.</li>
            </ul>
          </section>
          <section>
            <h2 className="font-pixel text-pixel-2">How real is it?</h2>
            <div className="mt-6 max-w-[60ch] space-y-4 text-body text-pretty text-pale">
              <p>Laid out by BitFlow in your browser, by simplified rules: it doesn&apos;t check timing, build a clock tree, or measure the space between wires the way a factory does.</p>
              <p>For the layout that&apos;s checked against the factory&apos;s rules, open your design in <Link href="/sandbox" className={LINK}>the Sandbox</Link> and press Lay out. That takes about a minute and a half, and OpenROAD does it.</p>
              <p>What we did check: we made up 2,000 designs and ran each finished chip beside its Verilog for 20,000 clock ticks. Every chip it made gave the same outputs. It turned down ten designs, because they need a kind of cell it doesn&apos;t have.</p>
              <p>Want yours on a chip that everyone shares? <Link href="/chip" className={LINK}>See the Living Chip</Link>.</p>
            </div>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
