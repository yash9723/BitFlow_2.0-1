/** app/guide/reference/page.tsx — the guide's reference: limits, shortcuts, the simulator's messages, and words. Public. */
import Link from "next/link";
import HelpfulBlock from "@/components/feedback/HelpfulBlock";
import Reference from "@/components/guide/Reference";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/guide/reference", "Limits, shortcuts, error messages and words: user guide", "Every limit on BitFlow, the keyboard shortcuts, what the Verilog simulator's error messages mean, and the words chip designers use.");
const PARTS = [["limits", "Limits"], ["shortcuts", "Keyboard shortcuts"], ["messages", "Error messages"], ["words", "Words"]] as const;

export default function GuideReference() {
  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-10 font-display font-normal sm:px-6 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-14">
        <nav aria-label="On this page" className="mb-8 text-[14px] lg:sticky lg:top-24 lg:mb-0 lg:self-start">
          <p><Link href="/guide" className="text-info hover:underline">User guide</Link></p>
          <ul className="mt-3 space-y-2">{PARTS.map(([id, t]) => <li key={id}><a href={`#${id}`} className="text-ghost hover:text-bright">{t}</a></li>)}</ul>
        </nav>
        <div className="min-w-0 text-[16px] leading-relaxed text-pale">
          <h1 className="font-serif text-[36px] leading-tight text-bright">Limits, shortcuts, error messages and words</h1>

          <Reference />
          <div className="mt-14"><HelpfulBlock target="guide-reference" /></div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
