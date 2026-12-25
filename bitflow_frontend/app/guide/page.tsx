/** app/guide/page.tsx — the user guide's contents. Public. */
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import GuideSearch from "@/components/guide/GuideSearch";
import { CHAPTERS, TASK_ITEMS } from "@/content/guide";
import PDF from "@/content/guide/pdf.json";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/guide", "User guide", "How to do everything on BitFlow, step by step, with a tour that points at the real buttons.");

export default function GuidePage() {
  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 pb-24 pt-10 font-display font-normal sm:px-6">
        <h1 className="font-serif text-[40px] leading-tight">User guide</h1>
        <p className="mt-2 max-w-[62ch] text-[17px] text-pale">Every task is step by step. Read it here, or press <strong className="font-semibold text-bright">Show me on the page</strong> and it points at the real buttons while you do it.</p>
        <GuideSearch items={TASK_ITEMS} />
        <p className="mt-4 text-[15px] text-ghost">To read it offline, <a href="/downloads/BitFlow-User-Guide.pdf" className="text-info hover:underline">download the PDF</a> ({PDF.pages} pages, {PDF.megabytes} MB).</p>
        {CHAPTERS.map((c) => (
          <section key={c.slug} className="mt-10 border-t border-rim/60 pt-6">
            {c.part && <p className="mb-4 mt-6 font-serif text-[30px] leading-tight">{c.part}</p>}
            <h2 className="font-serif text-[24px]"><Link href={`/guide/${c.slug}`} className="hover:text-phosphor">{c.title}</Link></h2>
            <p className="mt-1 text-[16px] text-ghost">{c.about}</p>
            <ul className="mt-3 grid gap-x-8 gap-y-1.5 text-[16px] sm:grid-cols-2">{c.tasks.map((t) => <li key={t.id}><Link href={`/guide/${c.slug}#${t.id}`} className="text-info hover:underline">{t.title}</Link></li>)}</ul>
          </section>
        ))}
        <section className="mt-10 border-t border-rim/60 pt-6">
          <h2 className="font-serif text-[24px]"><Link href="/guide/reference" className="hover:text-phosphor">Look something up</Link></h2>
          <p className="mt-1 text-[16px] text-ghost">Short answers that you can find without reading a whole task.</p>
          <ul className="mt-3 grid gap-x-8 gap-y-1.5 text-[16px] sm:grid-cols-2">{[["limits", "Limits"], ["shortcuts", "Keyboard shortcuts"], ["messages", "What an error message means"], ["words", "What a word means"]].map(([id, t]) => <li key={id}><Link href={`/guide/reference#${id}`} className="text-info hover:underline">{t}</Link></li>)}</ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
