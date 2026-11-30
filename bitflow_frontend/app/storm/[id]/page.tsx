/**
 * app/storm/[id]/page.tsx — a saved BitStorm sweep (POST /api/storm): the chart, every variant, and the exact
 * sources and settings, so any point can be rebuilt. Public to anyone with the link; not indexed.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import StormView from "@/components/StormView";
import type { StormPoint, StormSpec } from "@/lib/storm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "BitStorm sweep", robots: { index: false } };

export default async function StormRunPage({ params }: { params: { id: string } }) {
  const run = await prisma.stormRun.findUnique({ where: { id: params.id } });
  if (!run) notFound();
  const spec: StormSpec = JSON.parse(run.spec);
  const points: StormPoint[] = JSON.parse(run.points);
  const sent = points.filter((p) => p.serverPassed !== undefined).length;
  const measured = points.filter((p) => p.metrics.areaUm2 != null).length;

  return (
    <div className="space-y-6">
      <Link href="/storm" className="text-[11px] text-dim hover:text-ghost">← BitStorm</Link>
      <header>
        <h1 className="font-serif text-3xl">{run.title}</h1>
        <p className="text-[12px] text-ghost mt-1">
          {points.length} variant{points.length === 1 ? "" : "s"} of {spec.designs.map((d) => d.name).join(", ")}
          {spec.params.length ? `, sweeping ${spec.params.map((p) => `${p.name} ∈ {${p.values.join(", ")}}`).join(" × ")}` : ""}. {run.createdAt.toUTCString()}.
        </p>
        <p className="text-[12px] text-ghost mt-1">
          Tests, gates, logic depth and flip-flop bits were run in the author&apos;s browser (Icarus and Yosys).{" "}
          {measured ? `${measured} of ${sent} finalist${sent === 1 ? " was" : "s were"} re-tested and measured by BitFlow's server on SkyWater 130 nm at ${spec.periodNs} ns${spec.clock ? ` on ${spec.clock}` : ""} (power at default switching activity).`
            : sent ? `${sent} finalist${sent === 1 ? " was" : "s were"} sent to BitFlow's server, which couldn't measure ${sent === 1 ? "it" : "them"}; see the notes.` : "No finalists were measured on Sky130."}
        </p>
        {run.status !== "done" && <p className="mt-2 text-[12px] text-ghost" role="status">Still measuring (or stopped before it finished).</p>}
      </header>

      <StormView points={points} name={`bitstorm-${run.id}`} />

      <section className="space-y-2" aria-label="Sources">
        <h2 className="text-[14px]">Sources</h2>
        {[...spec.designs.map((d) => [d.name, d.code]), ["testbench", spec.testbench]].map(([name, code]) => (
          <details key={name} className="border border-rim rounded-xl bg-pit">
            <summary className="px-3 py-2 text-[12px] font-mono cursor-pointer">{name}</summary>
            <pre className="px-3 pb-3 text-[11px] font-mono overflow-x-auto whitespace-pre">{code}</pre>
          </details>
        ))}
      </section>
    </div>
  );
}
