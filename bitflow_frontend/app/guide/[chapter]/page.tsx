/** app/guide/[chapter]/page.tsx — one chapter of the user guide: its tasks, each step with its screenshot, and a tour of it on the real page. Public. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HelpfulBlock from "@/components/feedback/HelpfulBlock";
import CopyCode from "@/components/guide/CopyCode";
import Rich from "@/components/guide/Rich";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { CHAPTERS } from "@/content/guide";
import SHOTS from "@/content/guide/shots.json";
import { hasTour, shotOf, tourOf } from "@/lib/guide/types";
import { pageMeta } from "@/lib/site";

type Props = { params: { chapter: string } };
export const generateStaticParams = () => CHAPTERS.map((c) => ({ chapter: c.slug }));
export const dynamicParams = false;
const chapterOf = (slug: string) => CHAPTERS.find((c) => c.slug === slug);
export function generateMetadata({ params }: Props): Metadata { const c = chapterOf(params.chapter); return c ? pageMeta(`/guide/${c.slug}`, `${c.title}: user guide`, c.about) : { title: "Not found" }; }

export default function GuideChapter({ params }: Props) {
  const c = chapterOf(params.chapter); if (!c) notFound();
  const sizes = SHOTS as Record<string, number[]>;
  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-10 font-display font-normal sm:px-6 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-14">
        <nav aria-label="In this chapter" className="mb-8 text-[14px] lg:sticky lg:top-24 lg:mb-0 lg:self-start">
          <p><Link href="/guide" className="text-info hover:underline">User guide</Link></p>
          <ul className="mt-3 space-y-2">{c.tasks.map((t) => <li key={t.id}><a href={`#${t.id}`} className="text-ghost hover:text-bright">{t.title}</a></li>)}</ul>
        </nav>
        <div className="min-w-0">
          <h1 className="font-serif text-[36px] leading-tight">{c.title}</h1>
          <p className="mt-2 max-w-[62ch] text-[17px] text-pale">{c.about}</p>
          {c.tasks.map((t) => (
            <section key={t.id} id={t.id} aria-labelledby={`${t.id}-title`} className="mt-12 scroll-mt-20">
              <h2 id={`${t.id}-title`} className="font-serif text-[26px] leading-tight">{t.title}</h2>
              {t.why && <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-pale">{t.why}</p>}
              <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-ghost">
                {hasTour(t) && <Link href={tourOf(c.slug, t)} className="rounded-md bg-phosphor px-4 py-2 font-semibold text-void hover:bg-phosphor-glow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor">Show me on the page</Link>}
                {t.who === "learner" ? "You need a free account for this one." : "No account needed."}
              </p>
              <ol className="mt-8 space-y-9">
                {t.steps.map((s, i) => { const src = shotOf(c.slug, t.id, i), size = sizes[src]; return (
                  <li key={i} className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3">
                    <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full border border-rim text-[14px] tabular-nums text-ghost">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="max-w-[62ch] text-[16px] leading-relaxed text-pale"><Rich text={s.say} /></p>
                      {s.code && <div className="mt-3 max-w-[62ch]"><CopyCode code={s.code} /></div>}
                      {s.file?.[1] && <div className="mt-3 max-w-[62ch]"><CopyCode code={s.file[1]} title={s.file[0]} /></div>}
                      {s.run && <div className="mt-3 max-w-[62ch]"><CopyCode code={s.run} title="In a terminal" /></div>}
                      {s.prints && <div className="mt-3 max-w-[62ch]"><p className="mb-1.5 text-[14px] text-ghost">It answers something like this:</p><pre tabIndex={0} aria-label="What it answers" className="overflow-x-auto rounded-lg border border-rim/60 p-3 font-mono text-[13px] leading-relaxed text-ghost">{s.prints}</pre></div>}
                      {s.shot && size && <img src={src} width={size[0]} height={size[1]} loading="lazy" alt="" className="mt-4 h-auto w-full max-w-[720px] rounded-lg border border-rim" />}{/* eslint-disable-line @next/next/no-img-element */}
                    </div>
                  </li>); })}
              </ol>
              {t.trouble && <div className="mt-10"><h3 className="text-[18px] font-semibold text-bright">If something goes wrong</h3>
                <dl className="mt-3 max-w-[66ch] space-y-4 text-[16px] leading-relaxed">{t.trouble.map((x) => <div key={x.q}><dt className="text-bright">{x.q}</dt><dd className="mt-1 text-pale"><Rich text={x.a} /></dd></div>)}</dl></div>}
            </section>
          ))}
          <div className="mt-14"><HelpfulBlock target={`guide-${c.slug}`} what="chapter" /></div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
