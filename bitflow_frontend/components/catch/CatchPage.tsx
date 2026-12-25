/** components/catch/CatchPage.tsx — /catch and /catch/<n>: one mistake to find (components/catch/CatchLab.tsx), how it's played, and the others. */
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import CatchLab from "@/components/catch/CatchLab";
import Others from "@/components/catch/Others";
import { TRIES, XP } from "@/lib/catch/game";
import { CATCHES, latest, next, view } from "@/lib/catch/list";
import { breadcrumbs, jsonLd } from "@/lib/site";

const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

export default function CatchPage({ n }: { n: number }) {
  const c = view(n), now = latest(), coming = next();
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Catch the AI", "/catch"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10 md:pt-12">
        <p className="text-small text-ghost">{n === now ? "This week's" : <Link href="/catch" className={LINK}>This week&apos;s</Link>} · Number {n}</p>
        <h1 className="mt-4 font-pixel text-pixel-2 text-balance sm:text-pixel-3">Catch the AI</h1>
        <p className="mt-5 max-w-[66ch] text-lead text-pretty text-pale">An AI was asked for {c.title}. It builds, it passes the obvious test, and it&apos;s wrong. Find the inputs that show it, and point at the output that shouldn&apos;t be what it is.</p>
        <div className="mt-12"><CatchLab key={n} c={c} newest={n === now} /></div>
        <div className="mt-24 grid gap-x-16 gap-y-14 border-t border-rim/60 pt-14 lg:grid-cols-2">
          <section aria-labelledby="others"><h2 id="others" className="font-pixel text-pixel-2">The others</h2>
            <Others now={n} list={CATCHES.slice(0, now).map((x, i) => ({ n: i + 1, title: x.title })).reverse()} />
            <p className="mt-5 text-small text-ghost">{coming ? `The next one comes on Monday ${day(coming)}.` : "We're collecting the next ones."}</p>
          </section>
          <section aria-labelledby="how"><h2 id="how" className="font-pixel text-pixel-2">How it works</h2>
            <ul className="mt-7 max-w-[62ch] list-disc space-y-3 pl-5 text-body text-pretty text-pale marker:text-ghost">
              <li>The questions are ours, and so is a design that does what they ask. The mistakes are real. We asked a small model 822 times: 116 answers passed a simple test, and at least 43 of those were still wrong. We keep only code that builds in both Yosys and Icarus Verilog.</li>
              <li>Its design runs in your browser, on its own logic gates. Every test starts from a reset, and an output is read at the end of its cycle, just before the clock ticks.</li>
              <li>You have {TRIES} tries at pointing. Changing the test costs nothing, so be sure before you point.</li>
              <li>Finding this week&apos;s gives {XP} XP if you&apos;re signed in. You can play without an account.</li>
              <li>This is what checking hardware is: the code compiles, the simple test passes, and somebody has to ask what happens when both buttons are pressed. If you like it, <Link href="/famous-bugs" className={LINK}>these two bugs</Link> got into real machines.</li>
            </ul>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
