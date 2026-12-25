/**
 * app/famous-bugs/[slug]/page.tsx — one famous bug: something to break (components/bugs), what happened and where we read it (lib/bugs/cases.ts),
 * and three steps to mend it, judged like a Silicon Heist challenge (lib/heist/server.ts). ?step=1..3 picks the step. Public; judging needs an account.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import Readme from "@/components/Readme";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import DivideTable from "@/components/bugs/DivideTable";
import SwitchOn from "@/components/bugs/SwitchOn";
import HeistSolver from "@/components/heist/HeistSolver";
import WhenNear from "@/components/home/WhenNear";
import { getSessionUser } from "@/lib/auth-utils";
import { BENCHES } from "@/lib/bugs/benches";
import { CASES, caseOf } from "@/lib/bugs/cases";
import { detail } from "@/lib/heist/server";
import { KIND_ANSWER } from "@/lib/heist/types";
import { SITE_URL, breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const LINK = `text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`;
const PLAY: Record<string, () => JSX.Element> = { "pentium-division": DivideTable, "wire-telescope": SwitchOn };

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const c = caseOf(params.slug);
  return c ? pageMeta(`/famous-bugs/${c.slug}`, `${c.title}: ${c.short}`, c.lead, `/share/famous-bugs/${c.slug}`) : {};
}

export default async function FamousBugPage({ params, searchParams }: { params: { slug: string }; searchParams: { step?: string } }) {
  const c = caseOf(params.slug);
  if (!c) notFound();
  const user = await getSessionUser(), all = await Promise.all(c.steps.map((s) => detail(s.id, user?.id ?? null)));
  const asked = Number(searchParams.step), open = all.findIndex((d) => !d!.you?.solved), n = asked >= 1 && asked <= c.steps.length ? asked - 1 : Math.max(0, open), d = all[n]!, q = d.challenge;
  const source = all[c.steps.findIndex((s) => s.id === c.design)]!.challenge.source, bench = BENCHES[c.slug], back = `/famous-bugs/${c.slug}?step=${n + 1}`, Play = PLAY[c.slug], next = CASES[(CASES.indexOf(c) + 1) % CASES.length];
  const file = Buffer.from(JSON.stringify({ name: bench.file, code: source, testbench: bench.testbench, from: SITE_URL })).toString("base64url");
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Famous bugs", "/famous-bugs"], [c.title, `/famous-bugs/${c.slug}`]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1200px] px-4 pb-24 pt-8 sm:px-6 md:px-10 md:pt-12">
        <p className="text-small text-ghost"><Link href="/famous-bugs" className={LINK}>Famous bugs</Link> · {c.short}</p>
        <h1 className="mt-4 max-w-[20ch] font-pixel text-pixel-2 text-balance sm:text-pixel-3">{c.title}</h1>
        <p className="mt-5 max-w-[66ch] text-lead text-pretty text-pale">{c.lead}</p>
        <div className="mt-9"><Play /></div>

        <div className="mt-20 grid gap-x-16 gap-y-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section aria-labelledby="story">
            <h2 id="story" className="font-pixel text-pixel-2">What happened</h2>
            <div className="mt-7 max-w-[64ch] space-y-5 text-body text-pretty text-pale">
              {c.story.map((p) => <p key={p.text}>{p.text} <a href={p.from.url} rel="nofollow noopener" className={`whitespace-nowrap text-small text-ghost underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>{p.from.name}</a></p>)}
            </div>
          </section>
          <section aria-labelledby="real">
            <h2 id="real" className="font-pixel text-pixel-2">How real is this?</h2>
            <ul className="mt-7 max-w-[58ch] list-disc space-y-3 pl-5 text-body text-pretty text-pale marker:text-ghost">{c.real.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        </div>

        <section aria-labelledby="mend" className="mt-24 scroll-mt-24 border-t border-rim/60 pt-14" id="your-turn">
          <h2 id="mend" className="font-pixel text-pixel-2">Now mend it</h2>
          <p className="mt-5 max-w-[66ch] text-body text-pretty text-pale">Your answers aren&apos;t compared with ours. A solver looks for any way to make them go wrong, so every answer that works is right.</p>
          <nav aria-label="Steps" className="mt-7">
            <ol className="grid gap-2 sm:grid-cols-3">
              {c.steps.map((s, i) => { const done = all[i]!.you?.solved; return (
                <li key={s.id}><Link href={`/famous-bugs/${c.slug}?step=${i + 1}`} scroll={false} aria-current={i === n ? "step" : undefined} className={`block h-full rounded-lg border px-4 py-3 transition-colors ${i === n ? "border-phosphor bg-phosphor/[0.05]" : "border-rim hover:border-ghost"} ${FOCUS}`}>
                  <span className="block text-body text-bright">{i + 1}. {s.name}</span>
                  <span className={`mt-1 block text-small ${done ? "text-phosphor" : "text-ghost"}`}>{done ? `Solved, ${all[i]!.you!.points} points` : `${all[i]!.challenge.points} points, ${all[i]!.challenge.difficulty}`}</span>
                </Link></li>
              ); })}
            </ol>
          </nav>
          <div className="mt-9 grid gap-x-10 gap-y-10 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="text-lead font-semibold text-bright">{q.title}</h3>
              <div className="mt-3 max-w-[64ch]"><Readme prose md={q.brief} /></div>
              <h3 className="mt-8 text-body font-semibold text-bright">The design</h3>
              <pre tabIndex={0} aria-label="The design's Verilog" className={`mt-3 max-h-[560px] overflow-auto rounded-xl border border-rim bg-pit p-4 font-mono text-[12px] leading-relaxed text-pale ${FOCUS}`}><code>{source}</code></pre>
              <p className="mt-3 text-small text-ghost"><a href={`/import?from=bug#bitflow-import=${file}`} className={LINK}>Open it in the Sandbox</a> with a testbench that shows the bug, and look at the waves.</p>
            </div>
            <WhenNear key={q.id} className="min-h-[560px] min-w-0">
              <HeistSolver
                id={q.id} kind={q.kind} property={q.property} back={back} signedIn={!!user}
                starter={d.starter} answerHelp={q.help ?? KIND_ANSWER[q.kind]} inputs={[]} maxCycles={0}
                hintCosts={q.hintCosts} hints={d.hints} worth={d.worth} points={q.points}
                solved={d.you?.solved ?? false} earned={d.you?.points ?? 0} writeup={d.writeup}
              />
            </WhenNear>
          </div>
        </section>
        <p className="mt-20 text-body text-pale">Next: <Link href={`/famous-bugs/${next.slug}`} className={LINK}>{next.title}</Link>. Or look for secret ways into a chip in <Link href="/heist" className={LINK}>Silicon Heist</Link>.</p>
      </div>
      <SiteFooter />
    </main>
  );
}
