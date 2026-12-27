/** app/firmware/[id]/page.tsx — one task of /firmware: what to write, the board to try it on, and an answer checked on the server (app/api/firmware/check). */
import Link from "next/link";
import { notFound } from "next/navigation";
import FirmwareLab, { Rich } from "@/components/firmware/FirmwareLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { TASKS, taskById } from "@/lib/firmware/tasks";
import { prisma } from "@/lib/prisma";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor", plain = (s: string) => s.replace(/\*\*|`/g, "");
export function generateMetadata({ params }: { params: { id: string } }) { const t = taskById(params.id); return t ? pageMeta(`/firmware/${t.id}`, `${t.title}: C on a small RISC-V computer`, plain(t.say.join(" ")), "/share/firmware") : {}; }

export default async function TaskPage({ params }: { params: { id: string } }) {
  const t = taskById(params.id); if (!t) notFound(); const user = await getSessionUser(), next = TASKS.find((x) => x.n === t.n + 1), before = TASKS.find((x) => x.n === t.n - 1);
  const row = user ? await prisma.lessonProgress.findUnique({ where: { userId_kind_slug: { userId: user.id, kind: "challenge", slug: `fw-${t.id}` } }, select: { done: true, draft: true } }) : null;
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["C on your own CPU", "/firmware"], [t.title, `/firmware/${t.id}`]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <p className="text-small text-ghost"><Link href="/firmware" className={LINK}>C on the CPU you built</Link>, task {t.n} of {TASKS.length}</p>
        <h1 className="mt-4 font-pixel text-pixel-2 text-balance sm:text-pixel-3">{t.title}</h1>
        <div className="mb-10 mt-5 max-w-[72ch] space-y-3 text-body text-pretty text-pale">{t.say.map((s) => <p key={s}><Rich text={s} /></p>)}</div>
        <FirmwareLab key={t.id} signedIn={!!user} task={{ ...t, saved: row?.draft ?? null, done: row?.done ?? false }} />
        <nav aria-label="Tasks" className="mt-16 flex flex-wrap justify-between gap-4 border-t border-rim/60 pt-6 text-body">{before ? <Link href={`/firmware/${before.id}`} className={LINK}>Before: {before.title}</Link> : <span />}{next && <Link href={`/firmware/${next.id}`} className={LINK}>Next: {next.title}</Link>}</nav>
      </div>
      <SiteFooter />
    </main>
  );
}
