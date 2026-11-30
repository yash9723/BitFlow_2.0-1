/**
 * app/checks/[id]/page.tsx — one check run's report (lib/checks.ts): each step, its metrics, and every finding at
 * file:line. Only its owner can open it (others get a 404); not indexed.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import SiteHeader from "@/components/SiteHeader";
import type { CheckReport, Manifest } from "@/lib/checks";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check run", robots: { index: false } };

const MARK = { pass: ["✓", "text-phosphor"], fail: ["✗", "text-danger"], error: ["!", "text-danger"], skip: ["–", "text-dim"] } as const;

export default async function CheckRunPage({ params }: { params: { id: string } }) {
  const me = await getSessionUser();
  const run = me ? await prisma.checkRun.findFirst({ where: { id: params.id, userId: me.id } }) : null;
  if (!run) notFound();
  const report: CheckReport | null = run.report ? JSON.parse(run.report) : null;
  const manifest: Manifest = JSON.parse(run.manifest);

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link href="/tokens" className="text-[11px] text-dim hover:text-ghost">← Tokens and check runs</Link>
        <div>
          <h1 className="font-serif text-3xl">Check run <span className="font-mono text-[20px] text-ghost">{run.id}</span></h1>
          <p className="text-[12px] text-ghost mt-1">
            {run.source}, {run.createdAt.toUTCString()}. {manifest.sources.length} source file{manifest.sources.length === 1 ? "" : "s"},{" "}
            {manifest.tests.length} test{manifest.tests.length === 1 ? "" : "s"}. Inputs <span className="font-mono">{run.inputsSha.slice(0, 12)}</span>.
          </p>
          <div className={`mt-3 inline-block px-3 py-1 rounded-full border font-mono text-[12px] ${run.status === "pass" ? "border-phosphor/50 text-phosphor" : run.status === "running" ? "border-rim text-ghost" : "border-danger/50 text-danger"}`} role="status">
            {run.status === "running" ? "Still running (or stopped before it finished)" : run.status.toUpperCase()}
          </div>
        </div>

        {report?.steps.map((s) => (
          <section key={s.id} className="border border-rim rounded-xl bg-pit p-4 space-y-2" aria-label={s.name}>
            <h2 className="text-[14px]"><span className={MARK[s.status][1]}>{MARK[s.status][0]}</span> {s.name} <span className="text-ghost text-[12px]">· {s.summary}</span></h2>
            {s.tests && (
              <ul className="text-[12px] space-y-0.5">
                {s.tests.map((t) => <li key={t.name} className={t.passed ? "text-pale" : "text-danger"}>{t.passed ? "✓" : "✗"} {t.name}{t.summary ? ` — ${t.summary}` : ""}</li>)}
              </ul>
            )}
            {s.metrics && (
              <p className="text-[12px] font-mono text-ghost">{Object.entries(s.metrics).filter(([, v]) => v != null).map(([k, v]) => `${k} ${v}`).join("   ")}</p>
            )}
            {s.findings.length > 0 && (
              <ul className="text-[12px] font-mono space-y-0.5">
                {s.findings.map((f, i) => (
                  <li key={i} className={f.severity === "error" ? "text-danger" : f.severity === "warning" ? "text-pale" : "text-ghost"}>
                    {f.file ? `${f.file}${f.line ? `:${f.line}` : ""}  ` : ""}{f.severity}: <span className="whitespace-pre-wrap">{f.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
