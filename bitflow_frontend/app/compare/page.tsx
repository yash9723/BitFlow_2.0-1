/** app/compare/page.tsx — which Verilog site suits whom, ours among them, and what ChipDev's users can do now. Facts, sources and the date they were read: lib/compare.ts. Public. */
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { BEHIND, CHECKED, OURS, ROWS, SITES, type Fact, type Row } from "@/lib/compare";
import { prisma } from "@/lib/prisma";
import { SITE_URL, breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const revalidate = 3600;
export const metadata = pageMeta("/compare", "Which Verilog practice site is right for you?", "HDLBits, Codiode, QuickSilicon, HDL2Chips, EDA Playground and BitFlow side by side: price, problems, languages and how far they go towards a chip, with a source for every fact.");

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const LINK = `text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`;
const day = new Date(`${CHECKED}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Said({ fact }: { fact: Fact }) {
  return fact.from.startsWith("/") ? <Link href={fact.from} className={LINK}>{fact.text}</Link> : <a href={fact.from} rel="nofollow noopener" className={LINK}>{fact.text}</a>;
}

export default async function ComparePage() {
  const count = await prisma.question.count({ where: { archived: false } }).catch(() => null);      // no database while building: the row says less
  const ours: Record<Row, Fact> = { ...OURS, problems: { text: count ? String(count) : "See the list", from: "/problems" } };
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Compare", "/compare"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1200px] px-6 pb-24 pt-12 md:px-10 md:pt-16">
        <h1 className="max-w-[20ch] font-pixel text-pixel-2 text-balance sm:text-pixel-3">Which Verilog site is right for you?</h1>
        <p className="mt-6 max-w-[62ch] text-lead text-pretty text-pale">We make one of these, so read this with that in mind. Every fact about the others comes from their own pages, read on {day}, and links to where we found it.</p>

        <section aria-labelledby="pick" className="mt-16">
          <h2 id="pick" className="font-pixel text-pixel-2">Start from what you need</h2>
          <dl className="mt-8 divide-y divide-rim/60 border-y border-rim/60">
            {SITES.map((s) => (
              <div key={s.id} className="grid gap-x-12 gap-y-2 py-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <dt className="text-lead text-balance text-bright">{s.pick}</dt>
                <dd className="max-w-[62ch] text-body text-pretty text-pale"><a href={s.home} rel="nofollow noopener" className={`font-semibold text-bright underline decoration-rim underline-offset-4 hover:decoration-phosphor ${FOCUS}`}>{s.name}</a>. {s.why}</dd>
              </div>
            ))}
            <div className="grid gap-x-12 gap-y-2 py-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <dt className="text-lead text-balance text-bright">You want to see your code become a chip</dt>
              <dd className="max-w-[62ch] text-body text-pretty text-pale"><Link href="/live" className={`font-semibold text-bright underline decoration-rim underline-offset-4 hover:decoration-phosphor ${FOCUS}`}>BitFlow</Link>. Type Verilog and its chip lays itself out beside it. When you&apos;re ready, have it laid out for real, prove it can&apos;t break its rules, or put it on a chip you share with everyone. You can <Link href="/live" className={LINK}>try the live chip</Link> without an account.</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="table" className="mt-20">
          <h2 id="table" className="font-pixel text-pixel-2">Side by side</h2>
          <div role="region" aria-label="Comparison table" tabIndex={0} className={`-mx-6 mt-8 overflow-x-auto px-6 md:mx-0 md:px-0 ${FOCUS}`}>
            <table className="w-full min-w-[1040px] border-collapse text-left text-small">
              <thead><tr className="border-b border-rim align-bottom">
                <td className="sticky left-0 z-10 w-[130px] bg-void py-3 pr-4" />
                <th scope="col" className="w-[17%] bg-pit px-4 py-3 text-body font-semibold text-bright">BitFlow</th>
                {SITES.map((s) => <th key={s.id} scope="col" className="px-4 py-3 text-body font-semibold text-bright">{s.name}</th>)}
              </tr></thead>
              <tbody>
                {(Object.keys(ROWS) as Row[]).map((row) => (
                  <tr key={row} className="border-b border-rim/60 align-top">
                    <th scope="row" className="sticky left-0 z-10 bg-void py-4 pr-4 font-semibold text-ghost">{ROWS[row]}</th>
                    <td className="bg-pit px-4 py-4"><Said fact={ours[row]} /></td>
                    {SITES.map((s) => <td key={s.id} className="px-4 py-4"><Said fact={s.facts[row]} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-[70ch] text-small text-ghost">Prices and numbers change. If something here is wrong or out of date, <Link href="/contact" className={LINK}>tell us</Link> and we&apos;ll fix it.</p>
        </section>

        <div className="mt-20 grid gap-x-16 gap-y-16 md:grid-cols-2">
          <section aria-labelledby="behind">
            <h2 id="behind" className="font-pixel text-pixel-2 text-balance">Where the others are ahead of us</h2>
            <ul className="mt-7 max-w-[58ch] list-disc space-y-3 pl-5 text-body text-pretty text-pale marker:text-ghost">{BEHIND.map((b) => <li key={b}>{b}</li>)}</ul>
          </section>
          <section aria-labelledby="chipdev">
            <h2 id="chipdev" className="font-pixel text-pixel-2 text-balance">Did you use ChipDev?</h2>
            <div className="mt-7 max-w-[58ch] space-y-4 text-body text-pretty text-pale">
              <p><a href="https://chipdev.io/" rel="nofollow noopener" className={LINK}>ChipDev has shut down.</a> If you were preparing for interviews there, this is what we have for that:</p>
              <ul className="list-disc space-y-2 pl-5 marker:text-ghost">
                <li><Link href="/problems" className={LINK}>Problems</Link> graded by hidden tests. When you&apos;re wrong, it says which checks failed</li>
                <li><Link href="/interview" className={LINK}>Mock interviews</Link> against the clock</li>
                <li><Link href="/arena" className={LINK}>The Arena</Link>, for harder design questions</li>
              </ul>
              <p>We don&apos;t have ChipDev&apos;s questions or your old answers. QuickSilicon and Codiode cover interviews too.</p>
            </div>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
