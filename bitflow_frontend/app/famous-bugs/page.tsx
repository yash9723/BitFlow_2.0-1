/** app/famous-bugs/page.tsx — bugs that made history, to find, mend and prove gone (lib/bugs/cases.ts). Public; the three steps of each need an account. */
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { TablePicture, WakePicture } from "@/components/bugs/Pictures";
import { CASES } from "@/lib/bugs/cases";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const metadata = pageMeta("/famous-bugs", "Famous hardware bugs you can fix yourself", "The Pentium that couldn't divide and the NASA telescope that failed as it was switched on. Watch each one go wrong, mend the Verilog, and prove it can't happen again.", "/share/famous-bugs");
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-phosphor";
const PICTURES: Record<string, () => JSX.Element> = { "pentium-division": TablePicture, "wire-telescope": WakePicture };

export default function FamousBugsPage() {
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Famous bugs", "/famous-bugs"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1200px] px-6 pb-24 pt-12 md:px-10 md:pt-16">
        <h1 className="max-w-[18ch] font-pixel text-pixel-2 text-balance sm:text-pixel-3">Bugs that made history</h1>
        <p className="mt-6 max-w-[62ch] text-lead text-pretty text-pale">Two mistakes in digital logic, one worth $475 million and one worth a telescope. Each fits in a few lines of Verilog. Watch it go wrong, mend it, and prove that it can&apos;t come back.</p>
        <ul className="mt-14 divide-y divide-rim/60 border-y border-rim/60">
          {CASES.map((c) => { const Picture = PICTURES[c.slug]; return (
            <li key={c.slug}>
              <Link href={`/famous-bugs/${c.slug}`} className={`group grid items-center gap-x-14 gap-y-7 py-11 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] ${FOCUS}`}>
                <span className="block"><Picture /></span>
                <span className="block">
                  <span className="block text-small text-ghost">{c.short}</span>
                  <span className="mt-2 block max-w-[20ch] font-pixel text-pixel-2 text-balance transition-colors group-hover:text-phosphor">{c.title}</span>
                  <span className="mt-4 block max-w-[52ch] text-lead text-pretty text-pale">{c.line}</span>
                </span>
              </Link>
            </li>
          ); })}
        </ul>
        <p className="mt-10 max-w-[62ch] text-body text-pretty text-pale">Anyone can read the stories and break things here. To have your repair checked by a solver, you need a free account.</p>
      </div>
      <SiteFooter />
    </main>
  );
}
