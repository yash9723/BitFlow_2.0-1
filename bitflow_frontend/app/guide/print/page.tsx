/** app/guide/print/page.tsx — the whole user guide on one page, for scripts/make-guide-pdf.ts, which prints it and fills in the page numbers. */
import Reference from "@/components/guide/Reference";
import TaskSteps from "@/components/guide/TaskSteps";
import { CHAPTERS } from "@/content/guide";

export const metadata = { title: "User guide, to print", robots: { index: false } };
const REFERENCE = [["limits", "Limits"], ["shortcuts", "Keyboard shortcuts"], ["messages", "Error messages"], ["words", "Words"]];
/** A line of the contents. The script finds the page of the heading with this id. */
const Line = ({ id, title, chapter }: { id: string; title: string; chapter?: boolean }) => (
  <a href={`#${id}`} className={`flex items-baseline gap-2 ${chapter ? "mt-4 text-[17px] font-semibold text-bright" : "mt-[3px] pl-5 text-[14px] text-pale"}`}>
    <span>{title}</span><span aria-hidden className="min-w-4 flex-1 border-b border-dotted border-rim" /><span data-page-of={id} className="w-8 text-right tabular-nums" />
  </a>
);

export default function GuidePrint() {
  return (
    <main className="mx-auto max-w-[822px] bg-void p-4 font-display font-normal text-bright print:p-0">
      <section className="grid min-h-[1180px] content-center">
        <h1 className="font-serif text-[64px] leading-tight">BitFlow user guide</h1>
        <p className="mt-4 max-w-[40ch] text-[20px] leading-relaxed text-pale">How to do everything on BitFlow, step by step.</p>
        <p className="mt-10 text-[16px] text-ghost">On the site, every task can also point at the real buttons while you do it: <a href="https://bitflowvlsi.com/guide" className="text-info underline">bitflowvlsi.com/guide</a></p>
      </section>
      <section aria-labelledby="contents" className="break-before-page">
        <h2 id="contents" className="font-serif text-[36px] leading-tight">Contents</h2>
        {CHAPTERS.map((c) => <div key={c.slug} className="break-inside-avoid-page">{c.part && <p className="mt-8 font-serif text-[24px]">{c.part}</p>}<Line id={c.slug} title={c.title} chapter />{c.tasks.map((t) => <Line key={t.id} id={`${c.slug}.${t.id}`} title={t.title} />)}</div>)}
        <div className="break-inside-avoid-page"><Line id="reference" title="Look something up" chapter />{REFERENCE.map(([id, title]) => <Line key={id} id={id} title={title} />)}</div>
      </section>
      {CHAPTERS.map((c) => (
        <section key={c.slug} aria-labelledby={c.slug} className="break-before-page pt-2">
          <h2 id={c.slug} className="font-serif text-[36px] leading-tight">{c.title}</h2>
          <p className="mt-2 text-[17px] text-pale">{c.about}</p>
          {c.tasks.map((t) => (
            <section key={t.id} aria-labelledby={`${c.slug}.${t.id}`} className="mt-12">
              <h3 id={`${c.slug}.${t.id}`} className="font-serif text-[26px] leading-tight">{t.title}</h3>
              {t.why && <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-pale">{t.why}</p>}
              <p className="mt-2 text-[14px] text-ghost">{t.who === "learner" ? "You need a free account for this one." : "No account needed."}</p>
              <TaskSteps chapter={c.slug} task={t} />
            </section>
          ))}
        </section>
      ))}
      <section aria-labelledby="reference" className="break-before-page pt-2 text-[16px] leading-relaxed text-pale">
        <h2 id="reference" className="font-serif text-[36px] leading-tight text-bright">Look something up</h2>
        <Reference />
      </section>
    </main>
  );
}
