/** app/scripts/page.tsx — /scripts: Python on real chip reports (components/scripts/ScriptLab.tsx), the graded tasks, and where the files come from. Public; anyone can run Python, it stays in their browser. */
import Image from "next/image";
import Link from "next/link";
import ScriptLab from "@/components/scripts/ScriptLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { EXAMPLE } from "@/lib/scripts/example";
import { TASKS } from "@/lib/scripts/tasks";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/scripts", "Python for chip engineers", "Write the scripts chip engineers write every week, on real timing, area and voltage reports of chips we built. Python runs in your browser.", "/share/scripts");
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

export default async function ScriptsPage() {
  const user = await getSessionUser(), rows = user ? await prisma.lessonProgress.findMany({ where: { userId: user.id, kind: "challenge", done: true, slug: { startsWith: "py-" } }, select: { slug: true } }) : [], done = new Set(rows.map((r) => r.slug.slice(3)));
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Python for chip engineers", "/scripts"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3">Python for chip engineers</h1>
          <p className="max-w-[62ch] text-body text-pretty text-pale">Building one small chip leaves 700,000 lines of reports. Engineers don&apos;t read them, they write a script. Here&apos;s a chip we built, and its timing report. Follow a signal through it, and then let a few lines of Python read them all.</p>
        </div>
        <ScriptLab signedIn={!!user} files={EXAMPLE.files} source={EXAMPLE.source} />

        <div className="mt-24 grid gap-x-16 gap-y-14 border-t border-rim/60 pt-14 lg:grid-cols-2">
          <section aria-labelledby="tasks">
            <h2 id="tasks" className="font-pixel text-pixel-2 text-balance">Your turn</h2>
            <p className="mb-7 mt-5 max-w-[62ch] text-body text-pretty text-pale">Each task is a script somebody at a chip company writes in their first months. You see the files of one chip. Your script is then tried on five others, so it has to work and not just fit.{!user && " You can try them all, and need an account to have your answer checked."}</p>
            {[...new Set(TASKS.map((t) => t.part))].map((part) => <div key={part} className="mb-9 last:mb-0"><h3 className="mb-2 text-body font-semibold text-bright">{part}</h3><ul className="divide-y divide-rim/60 border-y border-rim/60">{TASKS.filter((t) => t.part === part).map((t) => <li key={t.id}><Link href={`/scripts/${t.id}`} className="flex items-baseline gap-4 py-3 text-body text-pale transition-colors hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor"><span className="w-6 text-right font-mono text-small tabular-nums text-ghost">{t.n}</span><span className="flex-1">{t.title}</span>{done.has(t.id) ? <span className="text-small text-phosphor">Solved</span> : <span className="text-small tabular-nums text-ghost">{t.xp} XP</span>}</Link></li>)}</ul></div>)}
          </section>
          <section aria-labelledby="real">
            <h2 id="real" className="font-pixel text-pixel-2 text-balance">Are they real?</h2>
            <div className="mt-5 max-w-[62ch] space-y-4 text-body text-pretty text-pale">
              <p>Yes. We designed a few small blocks, such as a serial port, a timer and a queue, and built each one several times with <a href="https://github.com/librelane/librelane" className={LINK}>LibreLane</a>, the open-source flow, on <a href="https://github.com/google/skywater-pdk" className={LINK}>SkyWater&apos;s 130 nm process</a>. That&apos;s 73 programs in a row, and these are the files they left behind.</p>
              <p>Some of these chips are too slow on purpose. A long report is cut after so many paths, and nothing else is changed. None of them was sent to a factory.</p>
              <p>The waveforms, logs and coverage are from simulations of the same blocks, some with bugs that we put in. The wafer maps come from <Link href="/fab" className={LINK}>our own fab</Link>, which is a simulation too.</p>
              <p>Python runs in your browser, with <a href="https://pyodide.org" className={LINK}>Pyodide</a>, unchanged and under the Mozilla Public License 2.0 (<a href="https://github.com/pyodide/pyodide/tree/0.27.7" className={LINK}>its source code</a>). Our server only compares what your script prints.</p>
            </div>
            <figure className="mt-8 max-w-[420px]"><Image src="/scripts/chips/fifo.webp" width={840} height={910} alt="The finished layout of the queue: rows of cells under a net of metal wires" className="h-auto w-full rounded-xl border border-rim" /><figcaption className="mt-3 text-small text-pretty text-ghost">The queue that most of the tasks are about: 743 working cells on 0.13 by 0.14 mm. The same run drew this picture.</figcaption></figure>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
