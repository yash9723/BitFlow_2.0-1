/** app/fab/case/[id]/page.tsx — one of the eight cases of /fab: wafers, a log, and a list of suspects (components/fab/CaseLab.tsx). Public. */
import Link from "next/link";
import { notFound } from "next/navigation";
import CaseLab from "@/components/fab/CaseLab";
import CaseList from "@/components/fab/CaseList";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { CASES, caseById, open } from "@/lib/fab/cases";
import { breadcrumbs, jsonLd, pageMeta } from "@/lib/site";

const LINK = "text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
export const generateStaticParams = () => CASES.map((c) => ({ id: c.id }));
export function generateMetadata({ params }: { params: { id: string } }) { const c = caseById(params.id); return c ? pageMeta(`/fab/case/${c.id}`, `${c.title}: which machine did it?`, c.story, "/share/fab") : {}; }

export default function CasePage({ params }: { params: { id: string } }) {
  const c = caseById(params.id); if (!c) notFound();
  return (
    <main className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Your own fab", "/fab"], [c.title, `/fab/case/${c.id}`]])) }} />
      <SiteHeader />
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-8 sm:px-6 md:px-10">
        <p className="text-small text-ghost"><Link href="/fab" className={LINK}>Your own fab</Link>, case {c.n} of {CASES.length}</p>
        <h1 className="mt-4 font-pixel text-pixel-2 text-balance sm:text-pixel-3">{c.title}</h1>
        <p className="mb-12 mt-5 max-w-[68ch] text-lead text-pretty text-pale">{c.story}</p>
        <CaseLab key={c.id} c={open(c)} />
        <section aria-labelledby="more" className="mt-24 max-w-[760px] border-t border-rim/60 pt-14"><h2 id="more" className="mb-7 font-pixel text-pixel-2">All the cases</h2><CaseList now={c.id} list={CASES.map(({ id, n, title }) => ({ id, n, title }))} /><p className="mt-5 text-small text-pretty text-ghost">The wafers and logs are made up. How they&apos;re solved is real.</p></section>
      </div>
      <SiteFooter />
    </main>
  );
}
