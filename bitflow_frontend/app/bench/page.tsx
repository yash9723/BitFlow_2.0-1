/** app/bench/page.tsx — BitFlow Bench: AI models ranked by the Verilog they write, test and fix (lib/bench/server.ts). Public. */
import Link from "next/link";
import BenchBoard from "@/components/bench/BenchBoard";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { prompt } from "@/lib/bench/bench";
import { SAMPLES } from "@/lib/bench/samples";
import { board } from "@/lib/bench/server";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/bench", "BitFlow Bench", "How well do AI models write, test and debug Verilog? Forty private tasks, graded by simulation. Run any model yourself and add it to the board.");

const h2 = "font-serif text-[22px]", p = "mt-2 max-w-[68ch] text-[15px] leading-relaxed text-pale", link = "text-info hover:underline";
const pre = "mt-3 overflow-x-auto rounded-lg border border-rim bg-pit p-4 font-mono text-[13px] leading-relaxed text-pale";
const EXAMPLE = { write: "Write a design", test: "Write a testbench", debug: "Fix a bug" };

export default async function BenchPage() {
  const user = await getSessionUser(), b = await board(user?.id ?? null);
  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">BitFlow Bench</h1>
        <p className="mt-2 max-w-[62ch] text-[16px] text-pale">How well do AI models write, test and debug Verilog? Every model gets the same {b.n} tasks. They are published nowhere, and simulation decides what&apos;s right.</p>

        <section aria-label="Ranking" className="mt-10">
          {b.rows.length ? (
            <>
              <BenchBoard board={b} staff={user?.role === "ADMIN"} />
              <p className="mt-4 max-w-[75ch] text-[14px] text-ghost">
                The bar around each point is the 95% margin of error. Where two bars overlap, the difference between two models can be chance. Results reported by members were run on their own computers; BitFlow grades the answers but can&apos;t check which model wrote them.
              </p>
            </>
          ) : <p className="rounded-xl border border-dashed border-rim p-8 text-[15px] text-pale">No model has finished all the tasks yet. <a href="#run" className={link}>Run the first one</a>.</p>}
        </section>

        <section aria-labelledby="run" className="mt-16">
          <h2 id="run" className={`${h2} scroll-mt-20`}>Run a model</h2>
          <p className={p}>
            You need Node 18 and any command that reads a question and prints an answer: a model on your own computer, or a script that asks one online. Your AI key stays with you. Make a <Link href="/tokens" className={link}>BitFlow token</Link> with
            {" "}&ldquo;Send a model&apos;s answers to BitFlow Bench&rdquo; ticked, then, in a copy of <a href="https://github.com/yash9723/BitFlow_2.0-1" className={link}>BitFlow&apos;s repository</a>:
          </p>
          <pre className={pre} tabIndex={0} aria-label="Commands">{`node cli/bitflow.mjs login\nnode cli/bitflow.mjs bench run --model "qwen3.5:4b" --cmd "ollama run qwen3.5:4b"`}</pre>
          <p className={p}>
            It asks {b.n + b.of.twin} questions, one at a time. You can stop and run the same line again later. The first answer to each task counts, and you see your result when all are answered. Everyone can then see the model&apos;s name, its results and your public name.
          </p>
        </section>

        <section aria-labelledby="how" className="mt-16">
          <h2 id="how" className={h2}>How it&apos;s graded</h2>
          <dl className="mt-4 grid gap-x-12 gap-y-7 md:grid-cols-2 [&_dd]:mt-1 [&_dd]:max-w-[58ch] [&_dd]:text-[15px] [&_dd]:leading-relaxed [&_dd]:text-pale [&_dt]:text-[15px] [&_dt]:font-semibold">
            <div><dt>Write, {b.of.write} tasks</dt><dd>A description and the ports. The answer runs side by side with BitFlow&apos;s own solution for 4,000 steps of random inputs, and every output has to match at every step.</dd></div>
            <div><dt>Test, {b.of.test} tasks</dt><dd>A correct module. The answer is a testbench that has to accept it and notice every one of up to five copies with a small mistake.</dd></div>
            <div><dt>Debug, {b.of.debug} tasks</dt><dd>A description and a module that doesn&apos;t do what it says. The repaired module is checked like a written one.</dd></div>
            <div><dt>Renamed, {b.of.twin} tasks</dt><dd>The writing tasks again, with every name made meaningless: <code>level</code> becomes <code>io_4</code>. A big drop shows how much a model leans on names. It doesn&apos;t count towards the ranking.</dd></div>
            <div><dt>What&apos;s taken from a reply</dt><dd>Thinking is left out. Then the longest code block that contains a module counts, or the whole reply if there is none. An answer that doesn&apos;t compile is wrong.</dd></div>
            <div><dt>What this can&apos;t tell you</dt><dd>These are small modules, 5 to 18 lines in BitFlow&apos;s own solutions, and each is asked once. The settings of a model (length limits, temperature, thinking) are up to whoever runs it and can change its result.</dd></div>
          </dl>
        </section>

        <section aria-labelledby="examples" className="mt-16">
          <h2 id="examples" className={h2}>What a model is asked</h2>
          <p className={p}>These three are examples. They are easier than the real tasks and don&apos;t count.</p>
          <div className="mt-4 divide-y divide-rim border-y border-rim">
            {SAMPLES.map((t) => (
              <details key={t.id} className="group py-3">
                <summary className="cursor-pointer text-[15px] text-pale hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">{EXAMPLE[t.group]}</summary>
                <pre className={`${pre} whitespace-pre-wrap`}>{prompt(t)}</pre>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="versions" className="mt-16">
          <h2 id="versions" className={h2}>Versions</h2>
          <p className={p}>{b.version ? `Version ${b.version}, December 2026: the first ${b.n} tasks.` : "This copy of BitFlow has no key to the real tasks, so it uses the three examples."} If the tasks or the grading change, the version goes up and the board starts again, so results on one board can always be compared.</p>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
