/** app/analog/[id]/page.tsx — one circuit of /analog (lib/analog/circuits.ts) with its task. Public; checking an answer needs an account. */
import Link from "next/link";
import { notFound } from "next/navigation";
import Bench from "@/components/analog/Bench";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { CIRCUITS, circuitById } from "@/lib/analog/circuits";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
const LINK = "underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
export function generateMetadata({ params }: { params: { id: string } }) { const c = circuitById(params.id); return c ? pageMeta(`/analog/${c.id}`, `${c.title}: shape your own transistors`, c.say[0], "/share/analog") : {}; }

export default async function CircuitPage({ params }: { params: { id: string } }) {
  const c = circuitById(params.id); if (!c) notFound(); const user = await getSessionUser(), done = !!user && !!(await prisma.lessonProgress.findFirst({ where: { userId: user.id, kind: "challenge", slug: `analog-${c.id}`, done: true }, select: { id: true } })), next = CIRCUITS[c.n];
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Shape your own transistors", "/analog"], [c.title, `/analog/${c.id}`]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <p className="text-small text-ghost"><Link href="/analog" className={LINK}>Shape your own transistors</Link>, circuit {c.n} of {CIRCUITS.length}</p>
        <div className="mb-8 mt-3 grid items-start gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]">
          <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3">{c.title}</h1>
          <div className="grid gap-x-10 gap-y-3 text-body text-pretty text-pale md:grid-cols-2">{c.say.map((s) => <p key={s}>{s}</p>)}</div>
        </div>
        <Bench id={c.id} signedIn={!!user} done={done} xp={c.xp} />
        {next && <p className="mt-16 border-t border-rim/60 pt-8 text-body text-pale">Next: <Link href={`/analog/${next.id}`} className={LINK}>{next.title}</Link></p>}
      </div>
      <SiteFooter />
    </main>
  );
}
