// Metadata and access for one problem. The page itself is a client component that loads the problem and
// needs an account to write, run or submit code. A visitor who is not signed in sees the problem
// statement here instead (read-only, server-rendered so it can be found), with a prompt to sign in.
// What a guest sees is the same text the problem API already sends to a learner's browser minus hints,
// the worked solution and starter code; hidden tests and the reference solution are never selected.
import Link from "next/link";
import type { Metadata } from "next";
import AuthGate from "@/components/AuthGate";
import SiteHeader from "@/components/SiteHeader";
import Readme from "@/components/Readme";
import ReportIssueLink from "@/components/feedback/ReportIssueLink";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { GATED, SITE_URL, breadcrumbs, jsonLd, pageMeta } from "@/lib/site";
import { plainStatement, problemFaq } from "@/lib/problem-faq";

const listOf = (json: string): string[] => { try { const v = JSON.parse(json); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
const examplesOf = (json: string): { input?: string; output?: string; explanation?: string }[] => { try { const v = JSON.parse(json); return Array.isArray(v) ? v : []; } catch { return []; } };

/** A guest may read a problem that is live and not a "find the bug" problem (those give away their parent's answer). */
const readable = (q: { archived: boolean; unlockAfter: string | null } | null) => !!q && !q.archived && !q.unlockAfter;

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const q = await prisma.question.findUnique({ where: { slug: params.slug }, select: { title: true, difficulty: true, archived: true, unlockAfter: true } });
  if (!q) return { ...GATED, title: "Problem not found" };
  const level = q.difficulty.toLowerCase();
  const description = `${q.title}: ${/^[aeiou]/.test(level) ? "an" : "a"} ${level} Verilog problem on BitFlow. Write the module, simulate it and get graded against hidden tests.`;
  return readable(q) ? pageMeta(`/problems/${params.slug}`, q.title, description) : { ...GATED, title: q.title, description };
}

export default async function Layout({ children, params }: { children: React.ReactNode; params: { slug: string } }) {
  const me = await getSessionUser();
  if (me) return <AuthGate>{children}</AuthGate>;

  const q = await prisma.question.findUnique({
    where: { slug: params.slug },
    select: { title: true, difficulty: true, category: true, tags: true, statement: true, constraints: true, examples: true, xpReward: true, archived: true, unlockAfter: true },
  });
  if (!q || !readable(q)) return <AuthGate>{children}</AuthGate>;   // sends the visitor to sign in

  // The page has the title already; and one version without formatting marks, for the questions and the search data.
  const text = q.statement.trim().replace(/^#{1,3} (.*)\n+/, (line, title: string) => (title.trim() === q.title ? "" : line));
  const statement = plainStatement(text);
  const constraints = listOf(q.constraints);
  const examples = examplesOf(q.examples);
  const faq = problemFaq({ title: q.title, statement, category: q.category, tags: listOf(q.tags), constraints, examples });
  const login = `/login?mode=register&next=${encodeURIComponent(`/problems/${params.slug}`)}`;
  const schema = {
    "@context": "https://schema.org", "@type": "LearningResource", name: q.title,
    description: statement.slice(0, 280), url: `${SITE_URL}/problems/${params.slug}`,
    learningResourceType: "Practice problem", educationalLevel: q.difficulty, about: q.category,
    isAccessibleForFree: true, inLanguage: "en",
  };

  const ways = (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Link href={login} className="rounded-lg bg-phosphor px-5 py-2.5 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow">Create a free account</Link>
      <Link href={login.replace("mode=register&", "")} className="text-body text-pale underline decoration-rim underline-offset-4 hover:text-bright">Sign in</Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-void text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Problems", "/problems"], [q.title, `/problems/${params.slug}`]])) }} />
      {faq.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
          "@context": "https://schema.org", "@type": "FAQPage",
          mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        }) }} />
      )}
      <SiteHeader />
      <main className="no-ligatures max-w-3xl mx-auto px-6 py-10 space-y-6">
        <nav aria-label="Breadcrumb" className="font-mono text-[11px] text-dim">
          <Link href="/problems" className="hover:text-bright">Problems</Link> <span aria-hidden>/</span> {q.category}
        </nav>
        <header className="space-y-2">
          <h1 className="font-serif text-3xl leading-tight">{q.title}</h1>
          <p className="font-mono text-[11px] uppercase tracking-widest text-ghost">{q.difficulty} · {q.category} · {q.xpReward} XP</p>
          <ReportIssueLink slug={params.slug} className="font-mono text-[11px]" />
        </header>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border border-phosphor/30 bg-phosphor/5 p-5">
          <p className="text-body text-pale">Solve it in your browser and have it graded. It&apos;s free.</p>
          {ways}
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-lg">Problem</h2>
          <div className="space-y-1 [&_code]:text-[13px] [&_li]:text-[14px] [&_li]:[font-family:inherit] [&_p]:text-[14px] [&_p]:[font-family:inherit] [&_pre_code]:text-[12.5px] [&_table]:text-[13px]"><Readme md={text} /></div>
        </section>

        {constraints.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display text-lg">Constraints</h2>
            <ul className="list-disc pl-5 text-[14px] text-ghost space-y-1">{constraints.map((c, i) => <li key={i}>{c}</li>)}</ul>
          </section>
        )}

        {examples.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-lg">Examples</h2>
            {examples.map((e, i) => (
              <div key={i} className="rounded-lg border border-rim/60 bg-surface/40 p-4 text-[13px] space-y-1">
                {e.input != null && <p><span className="text-dim">Input: </span><code className="text-bright">{e.input}</code></p>}
                {e.output != null && <p><span className="text-dim">Output: </span><code className="text-bright">{e.output}</code></p>}
                {e.explanation && <p className="text-ghost">{e.explanation}</p>}
              </div>
            ))}
          </section>
        )}

        <section className="grid overflow-hidden rounded-xl border border-rim sm:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
          <div className="space-y-4 self-center p-5 sm:p-7">
            <h2 className="font-display text-lg">Try it, and see what happened</h2>
            <p className="max-w-[60ch] text-body text-pretty text-pale">Every answer is run against hidden tests. If yours is wrong, you see which checks it failed, with your own design&apos;s waveform from the failing test.</p>
            {ways}
          </div>
          {/* Only the receipt and the wave: the code beside them would be most of an answer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sandbox/judge.webp" width={800} height={963} loading="lazy" alt="After a wrong answer: the judge's receipt names the two checks that failed, with the design's own waveform under it" className="h-auto w-full max-sm:border-t sm:border-l border-rim" />
        </section>

        {faq.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-lg">Common questions</h2>
            <dl className="space-y-3 text-[14px]">
              {faq.map((f) => (
                <div key={f.q}>
                  <dt className="text-bright">{f.q}</dt>
                  <dd className="text-ghost leading-relaxed">{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </main>
    </div>
  );
}
