/** app/scripts/[id]/page.tsx — one task of /scripts: what to find out, the files of one chip to try it on, and an answer that's checked on others (app/api/scripts). */
import Link from "next/link";
import { notFound } from "next/navigation";
import { Rich } from "@/components/firmware/FirmwareLab";
import ScriptLab from "@/components/scripts/ScriptLab";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { TASKS, taskById } from "@/lib/scripts/tasks";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor", plain = (s: string) => s.replace(/\*\*|`/g, "");
export function generateMetadata({ params }: { params: { id: string } }) { const t = taskById(params.id); return t ? pageMeta(`/scripts/${t.id}`, `${t.title} Python for chip engineers`, plain(t.say.join(" ")), "/share/scripts") : {}; }

export default async function TaskPage({ params }: { params: { id: string } }) {
  const t = taskById(params.id); if (!t) notFound(); const user = await getSessionUser(), next = TASKS.find((x) => x.n === t.n + 1), before = TASKS.find((x) => x.n === t.n - 1);
  const row = user ? await prisma.lessonProgress.findUnique({ where: { userId_kind_slug: { userId: user.id, kind: "challenge", slug: `py-${t.id}` } }, select: { done: true, draft: true } }) : null;
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Python for chip engineers", "/scripts"], [t.title, `/scripts/${t.id}`]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <p className="text-small text-ghost"><Link href="/scripts" className={LINK}>Python for chip engineers</Link>, task {t.n} of {TASKS.length}</p>
        <h1 className="mt-4 font-pixel text-pixel-2 text-balance sm:text-pixel-3">{t.title}</h1>
        <div className="mb-10 mt-5 max-w-[78ch] space-y-3 text-body text-pretty text-pale">{t.say.map((s) => <p key={s}><Rich text={s} /></p>)}</div>
        <ScriptLab key={t.id} signedIn={!!user} files={t.id} task={{ ...t, saved: row?.draft ?? null, done: row?.done ?? false }} />
        <nav aria-label="Tasks" className="mt-16 flex flex-wrap justify-between gap-4 border-t border-rim/60 pt-6 text-body">{before ? <Link href={`/scripts/${before.id}`} className={LINK}>Before: {before.title}</Link> : <span />}{next && <Link href={`/scripts/${next.id}`} className={LINK}>Next: {next.title}</Link>}</nav>
      </div>
      <SiteFooter />
    </main>
  );
}
