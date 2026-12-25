/**
 * app/heist/[id]/page.tsx — one Silicon Heist challenge: the brief, the design under investigation, and the solver
 * (components/heist/HeistSolver.tsx). Only the public view reaches the page (lib/heist/server.ts detail).
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Readme from "@/components/Readme";
import HeistSolver from "@/components/heist/HeistSolver";
import { getSessionUser } from "@/lib/auth-utils";
import { homeOf } from "@/lib/bugs/cases";
import { detail } from "@/lib/heist/server";
import { KIND_ANSWER, KIND_LABEL } from "@/lib/heist/types";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  const d = await detail(params.id, null);
  return d ? pageMeta(`/heist/${params.id}`, `${d.challenge.title} · Silicon Heist`, `${KIND_LABEL[d.challenge.kind]}: a hardware-security challenge graded by a formal checker.`) : {};
}

export default async function HeistChallengePage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  const d = await detail(params.id, user?.id ?? null);
  if (!d) notFound();
  const home = homeOf(params.id);
  if (home) redirect(home);      // a famous bug's step
  const c = d.challenge;
  const ports = [...(c.inputs ?? []).map((p) => `input ${p.width > 1 ? `[${p.width - 1}:0] ` : ""}${p.name}`),
                 ...(c.outputs ?? []).map((p) => `output ${p.width > 1 ? `[${p.width - 1}:0] ` : ""}${p.name}`)];

  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-6xl mx-auto px-6 pt-10 pb-20">
        <Link href="/heist" className="font-term text-[12px] text-dim hover:text-pale">← Silicon Heist</Link>
        <p className="mt-6 font-term text-[11px] uppercase tracking-[0.2em] text-dim">
          {KIND_LABEL[c.kind]} · {c.difficulty} · {c.points} points · {d.solves === 0 ? "unsolved" : `${d.solves} solve${d.solves === 1 ? "" : "s"}`}
        </p>
        <h1 className="mt-2 font-serif text-[32px] leading-tight">{c.title}</h1>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="min-w-0 space-y-6">
            <Readme prose md={c.brief} />
            <section aria-labelledby="src">
              <h2 id="src" className="font-term text-[12px] uppercase tracking-[0.16em] text-pale">The design · {c.top}</h2>
              {ports.length > 0 && <p className="mt-1 font-term text-[11px] text-dim">clk, rst (synchronous, active high), {ports.join(", ")}</p>}
              <pre className="mt-3 max-h-[560px] overflow-auto rounded-xl border border-rim bg-black/30 p-4 font-term text-[12px] leading-relaxed text-pale"><code>{c.source}</code></pre>
              <p className="mt-2 text-[12px] text-dim">
                Try it first in the <Link href="/sandbox" className="text-info hover:underline">sandbox</Link>: simulate it, or run a formal cover to make the solver look for you.
              </p>
            </section>
          </div>

          <HeistSolver
            id={c.id} kind={c.kind} signedIn={!!user}
            starter={d.starter} answerHelp={KIND_ANSWER[c.kind]}
            inputs={c.inputs?.map((p) => `${p.name}${p.width > 1 ? `[${p.width}]` : ""}`) ?? []} maxCycles={c.maxCycles ?? 0}
            hintCosts={c.hintCosts} hints={d.hints} worth={d.worth} points={c.points}
            solved={d.you?.solved ?? false} earned={d.you?.points ?? 0} writeup={d.writeup}
          />
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
