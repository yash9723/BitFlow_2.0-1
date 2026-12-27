/** app/firmware/page.tsx — /firmware: C on the CPU a learner built (components/firmware/FirmwareLab.tsx), the graded tasks, and how a CPU with neither bytes nor interrupts manages. Public; compiling needs an account. */
import Link from "next/link";
import FirmwareLab from "@/components/firmware/FirmwareLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { EXAMPLES } from "@/lib/firmware/examples";
import ready from "@/lib/firmware/examples.json";
import type { Built } from "@/lib/firmware/image";
import { TASKS } from "@/lib/firmware/tasks";
import { prisma } from "@/lib/prisma";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/firmware", "C on the CPU you built", "Write C, and it runs on a small RISC-V computer in your browser, on the processor you built from gates. LEDs, buttons, a serial line, a timer and interrupts.", "/share/firmware");
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

export default async function FirmwarePage() {
  const user = await getSessionUser(), rows = user ? await prisma.lessonProgress.findMany({ where: { userId: user.id, kind: "challenge", done: true, slug: { startsWith: "fw-" } }, select: { slug: true } }) : [], done = new Set(rows.map((r) => r.slug.slice(3)));
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["C on your own CPU", "/firmware"]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3">C on the CPU you built</h1>
          <p className="max-w-[60ch] text-body text-pretty text-pale">This is a small RISC-V computer with eight LEDs, six buttons and a serial line. It runs real C from a real compiler, on our processor or on the one you made from gates.</p>
        </div>
        <FirmwareLab signedIn={!!user} examples={EXAMPLES.map((e) => ({ ...e, built: (ready.built as unknown as Record<string, Built>)[e.id] }))} />

        <div className="mt-24 grid gap-x-16 gap-y-14 border-t border-rim/60 pt-14 lg:grid-cols-2">
          <section aria-labelledby="tasks">
            <h2 id="tasks" className="font-pixel text-pixel-2 text-balance">Your turn</h2>
            <p className="mb-7 mt-5 max-w-[62ch] text-body text-pretty text-pale">Each task is a small piece of what firmware engineers write every day. Your program is judged by what the board does, with buttons pressed at moments you can&apos;t know.{!user && " You need an account to try them."}</p>
            {[...new Set(TASKS.map((t) => t.part))].map((part) => <div key={part} className="mb-9 last:mb-0"><h3 className="mb-2 text-body font-semibold text-bright">{part}</h3><ul className="divide-y divide-rim/60 border-y border-rim/60">{TASKS.filter((t) => t.part === part).map((t) => <li key={t.id}><Link href={`/firmware/${t.id}`} className="flex items-baseline gap-4 py-3 text-body text-pale transition-colors hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor"><span className="w-6 text-right font-mono text-small tabular-nums text-ghost">{t.n}</span><span className="flex-1">{t.title}</span>{done.has(t.id) ? <span className="text-small text-phosphor">Solved</span> : <span className="text-small tabular-nums text-ghost">{t.xp} XP</span>}</Link></li>)}</ul></div>)}
          </section>
          <section aria-labelledby="how">
            <h2 id="how" className="font-pixel text-pixel-2 text-balance">How can it?</h2>
            <div className="mt-6 max-w-[62ch] space-y-4 text-body text-pretty text-pale">
              <p>The CPU from <Link href="/problems/rv-cpu" className={LINK}>the last RISC-V step</Link> can only load and store whole words, and it has never heard of interrupts. C needs both. So the computer around it uses two old tricks, and the CPU stays exactly as you built it.</p>
              <p><strong className="font-semibold text-bright">Bytes.</strong> Every byte of memory has a second address, where it&apos;s a word of its own. The Cortex-M3 does this with single bits, and calls it bit-banding. A byte load becomes a shift and a word load.</p>
              <p><strong className="font-semibold text-bright">Interrupts.</strong> When a device wants attention, the computer answers the CPU&apos;s next fetch with an instruction of its own: a jump to your <code className="font-mono text-bright">interrupt</code> function. Devices did the same to the Intel 8080 in 1974.</p>
              <p>The compiler is GCC. RISC-V&apos;s own <a href="https://github.com/riscv-software-src/riscv-tests" className={LINK}>instruction tests</a> pass here, all 41 that apply, on a CPU made of gates as well.</p>
              <p>What&apos;s different from a real chip: the clock runs at {(50_000).toLocaleString("en")} ticks a second so that gates can keep up in a browser, and every instruction takes one tick. The board you see is a <a href="https://github.com/emard/ulx3s" className={LINK}>ULX3S</a> by EMARD and Radiona. It&apos;s only drawn here.</p>
            </div>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
