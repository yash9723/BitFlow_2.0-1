/** app/analog/page.tsx — /analog: real analog circuits to size by hand, simulated in the page with SkyWater's transistors (components/analog). Opens on the first one. Public. */
import Link from "next/link";
import Bench from "@/components/analog/Bench";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { CIRCUITS } from "@/lib/analog/circuits";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/analog", "Shape your own transistors", "Pull real transistors into shape and watch the circuit answer. A current mirror, a clock and an amplifier, simulated in your browser with SkyWater's own models.", "/share/analog");
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

export default async function AnalogPage() {
  const user = await getSessionUser(), rows = user ? await prisma.lessonProgress.findMany({ where: { userId: user.id, kind: "challenge", done: true, slug: { startsWith: "analog-" } }, select: { slug: true } }) : [], done = new Set(rows.map((r) => r.slug.slice(7))), c = CIRCUITS[0];
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Shape your own transistors", "/analog"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3">Shape your own transistors</h1>
          <p className="max-w-[64ch] text-body text-pretty text-pale">Analog circuits aren&apos;t written, they&apos;re sized. These two transistors should pass the same 10 µA, whatever the voltage. Pull them into shape until the curve stays inside the band.</p>
        </div>
        <Bench id={c.id} signedIn={!!user} done={done.has(c.id)} xp={c.xp} />

        <div className="mt-24 grid gap-x-16 gap-y-14 border-t border-rim/60 pt-14 lg:grid-cols-2">
          <section aria-labelledby="circuits">
            <h2 id="circuits" className="font-pixel text-pixel-2 text-balance">Six circuits</h2>
            <p className="mb-7 mt-5 max-w-[62ch] text-body text-pretty text-pale">Each is in nearly every chip there is. Each starts out wrong, and only its sizes can put it right.{!user && " You can work on them all, and need an account to have your answer checked."}</p>
            <ul className="divide-y divide-rim/60 border-y border-rim/60">{CIRCUITS.map((x) => <li key={x.id}><Link href={`/analog/${x.id}`} className="group flex items-baseline gap-4 py-4 text-body text-pale transition-colors hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor"><span className="text-lead font-semibold text-bright group-hover:text-phosphor">{x.title}</span><span className="hidden min-w-0 flex-1 truncate text-small text-ghost sm:block">{x.goals.map((g) => g.name).join(", ")}</span><span className={`ml-auto shrink-0 text-small tabular-nums ${done.has(x.id) ? "text-phosphor" : "text-ghost"}`}>{done.has(x.id) ? "Solved" : `${x.xp} XP`}</span></Link></li>)}</ul>
          </section>
          <section aria-labelledby="real">
            <h2 id="real" className="font-pixel text-pixel-2 text-balance">How real is it?</h2>
            <div className="mt-5 max-w-[62ch] space-y-4 text-body text-pretty text-pale">
              <p>The simulator is <a href="https://ngspice.sourceforge.io" className={LINK}>ngspice</a>, which engineers use too, built to run in your browser. The transistors are those of <a href="https://github.com/google/skywater-pdk" className={LINK}>SkyWater&apos;s 130 nm process</a>, with its own models for a typical chip at 27 °C. Only the last circuit goes from −40 to 125 °C.</p>
              <p>We compared it with the ordinary ngspice on 15,560 numbers from 90 circuits, and with SkyWater&apos;s own library on 1,000 transistors. The largest difference was about a millionth of a percent.</p>
              <p>Widths and lengths on the chip are to scale. The heights aren&apos;t, and the wires are drawn as wide as they look good. They have no resistance here, and all transistors of a kind are exactly alike, which they never are on a real chip. What chance would add is only worked out for the comparator, for its two inputs and from SkyWater&apos;s own numbers.</p>
              <p>Whose software this is, and under which licences: <a href="/analog/NOTICE.txt" className={LINK}>the notices</a>.</p>
            </div>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
