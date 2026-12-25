/** app/guide/[chapter]/page.tsx — one chapter of the user guide: its tasks, each step with its screenshot, and a tour of it on the real page. Public. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HelpfulBlock from "@/components/feedback/HelpfulBlock";
import TaskSteps from "@/components/guide/TaskSteps";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { CHAPTERS } from "@/content/guide";
import { hasTour, tourOf } from "@/lib/guide/types";
import { pageMeta } from "@/lib/site";

type Props = { params: { chapter: string } };
export const generateStaticParams = () => CHAPTERS.map((c) => ({ chapter: c.slug }));
export const dynamicParams = false;
const chapterOf = (slug: string) => CHAPTERS.find((c) => c.slug === slug);
export function generateMetadata({ params }: Props): Metadata { const c = chapterOf(params.chapter); return c ? pageMeta(`/guide/${c.slug}`, `${c.title}: user guide`, c.about) : { title: "Not found" }; }

export default function GuideChapter({ params }: Props) {
  const c = chapterOf(params.chapter); if (!c) notFound();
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
              <TaskSteps chapter={c.slug} task={t} />
            </section>
          ))}
          <div className="mt-14"><HelpfulBlock target={`guide-${c.slug}`} what="chapter" /></div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
