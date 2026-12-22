/** app/core/teach/page.tsx — the six-week CPU lab for teachers: the plan (lib/core/kit.ts), marking, and one button that sets it up. Public, printable. */
import Link from "next/link";
import CreateKitClass from "@/components/core/CreateKitClass";
import PrintButton from "@/components/PrintButton";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { ACADEMY_TOPIC_META } from "@/lib/academy-meta";
import { getSessionUser } from "@/lib/auth-utils";
import { KIT } from "@/lib/core/kit";
import { lessonHref, parseLessonKey } from "@/lib/lessons";
import { RISCV_PROBLEMS } from "@/lib/problems/riscv";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/core/teach", "A six-week CPU lab for your class", "Students design a RISC-V processor in Verilog, play Snake on it and race it. A week-by-week plan with questions, answers and marking, set up with one button.");

const MARKS: [what: string, who: string, marks: number][] = [
  ["The six CPU steps, weeks 1 to 4 (10 each)", "BitFlow, with hidden tests", 60],
  ["A working CPU in the race, week 5", "BitFlow, on made-up programs", 10],
  ["10% faster or 10% smaller, week 6", "BitFlow, measured as a chip", 10],
  ["Explaining the design, a few minutes each", "You, with the questions below", 20],
];

/** A week's assignment as links. */
function task(key: string) {
  const m = parseLessonKey(key);
  return m ? { title: m.title, href: lessonHref(m.kind, m.slug) } : { title: RISCV_PROBLEMS.find((p) => p.slug === key)!.title, href: `/problems/${key}` };
}

export default async function TeachPage() {
  const user = await getSessionUser(), link = "text-info hover:underline", h2 = "font-serif text-[24px] leading-tight";
  return (
    <main className="min-h-screen bg-void text-bright">
      <div className="print:hidden"><SiteHeader /></div>
      <div className="print-page mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">A six-week CPU lab for your class</h1>
        <p className="mt-3 max-w-[62ch] text-[17px] text-pale">
          Students design a RISC-V processor in Verilog, one part a week. By week 4 it plays Snake. Then they race it, and make it better.
        </p>
        <div className="mt-6 flex flex-wrap gap-2 print:hidden">
          <a href="#create" className="rounded-md bg-phosphor px-4 py-2.5 text-[15px] font-semibold text-void hover:bg-phosphor/85">Set it up</a>
          <PrintButton>Print the plan</PrintButton>
        </div>

        <h2 className={`${h2} mt-14`}>What you need</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[16px] text-pale marker:text-ghost">
          <li>A computer with a browser for each student or pair. Nothing to install.</li>
          <li>A free BitFlow account each. Students under 18 also need a parent&apos;s consent, so have everyone sign up before week 1.</li>
          <li>Some Verilog: modules, <code>assign</code>, <code>always</code> blocks and <code>case</code>. If they&apos;re new to it, start with <Link href="/academy/gates-to-verilog" className={link}>From Gates to Verilog</Link>.</li>
        </ul>

        <section id="create" className="mt-14 scroll-mt-20 print:hidden">
          <h2 className={h2}>Set it up</h2>
          <ol className="mb-6 mt-3 list-decimal space-y-2 pl-5 text-[16px] text-pale marker:text-ghost">
            <li>Create the class. All six assignments are added, each due a week after the one before.</li>
            <li>Give students the join code from the class page.</li>
            <li>Follow the progress grid there. It shows who is on time, late or stuck, and exports to a spreadsheet.</li>
          </ol>
          <CreateKitClass signedIn={!!user} />
        </section>

        <section className="mt-14 break-inside-avoid">
          <h2 className={h2}>Marking</h2>
          <p className="mt-2 text-[16px] text-pale">One way to split 100 marks. BitFlow checks the first 80 for you.</p>
          <table className="mt-4 w-full text-[15px]">
            <thead className="border-b border-rim text-left text-[14px] text-ghost"><tr><th scope="col" className="py-2 pr-4 font-normal">What</th><th scope="col" className="py-2 pr-4 font-normal">Checked by</th><th scope="col" className="py-2 text-right font-normal">Marks</th></tr></thead>
            <tbody>{MARKS.map(([what, who, marks]) => <tr key={what} className="border-b border-rim/50"><th scope="row" className="py-2.5 pr-4 text-left font-normal">{what}</th><td className="py-2.5 pr-4 text-pale">{who}</td><td className="py-2.5 text-right tabular-nums">{marks}</td></tr>)}</tbody>
          </table>
          <ul className="mt-5 list-disc space-y-2 pl-5 text-[16px] text-pale marker:text-ghost">
            <li>The grid marks late work. How much that costs is up to you.</li>
            <li>Correct designs for a small part all look alike. The class page points out pairs that are 90% the same once names, comments and the starter code are taken away: a reason to ask, not proof.</li>
            <li>For week 6, give credit for a clear prediction even when the change made things worse.</li>
          </ul>
        </section>

        <h2 className={`${h2} mt-14 break-after-avoid`}>Week by week</h2>
        {KIT.map((w, i) => {
          const chapter = ACADEMY_TOPIC_META.find((t) => t.slug === w.read)!;
          return (
            <section key={w.title} aria-labelledby={`week-${i + 1}`} className="mt-8 break-inside-avoid border-t border-rim pt-6">
              <h3 id={`week-${i + 1}`} className="text-[19px] font-semibold"><span className="text-ghost">Week {i + 1}.</span> {w.title}</h3>
              <p className="mt-1 text-[16px] text-pale">{w.goal}</p>
              <dl className="mt-4 grid gap-x-6 gap-y-3 text-[15px] sm:grid-cols-[110px_1fr]">
                <dt className="text-ghost">Read first</dt><dd><Link href={`/academy/${chapter.slug}`} className={link}>{chapter.title}</Link></dd>
                <dt className="text-ghost">Set</dt><dd>{w.set.map((s) => { const t = task(s); return <span key={s} className="block"><Link href={t.href} className={link}>{t.title}</Link></span>; })}</dd>
                <dt className="text-ghost">In class</dt><dd className="space-y-1.5 text-pale">{w.inClass.map((t) => <p key={t}>{t}</p>)}</dd>
                <dt className="text-ghost">Ask</dt>
                <dd className="space-y-3">{w.ask.map(({ q, a }) => <div key={q}><p className="font-semibold">{q}</p><p className="mt-0.5 text-pale">{a}</p></div>)}</dd>
              </dl>
            </section>
          );
        })}
      </div>
      <div className="print:hidden"><SiteFooter /></div>
    </main>
  );
}
