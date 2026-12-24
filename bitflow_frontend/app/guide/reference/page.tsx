/** app/guide/reference/page.tsx — the guide's reference: limits, shortcuts, the simulator's messages, and words. Public. */
import Link from "next/link";
import HelpfulBlock from "@/components/feedback/HelpfulBlock";
import Rich from "@/components/guide/Rich";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { LIMITS, MESSAGES, WORDS } from "@/content/guide/reference";
import { SHEET } from "@/lib/shortcuts";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/guide/reference", "Limits, shortcuts, error messages and words: user guide", "Every limit on BitFlow, the keyboard shortcuts, what the Verilog simulator's error messages mean, and the words chip designers use.");
const PARTS = [["limits", "Limits"], ["shortcuts", "Keyboard shortcuts"], ["messages", "Error messages"], ["words", "Words"]] as const;
const H2 = "scroll-mt-20 font-serif text-[26px] leading-tight", TD = "py-2 pr-4 align-top";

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

          <section aria-labelledby="limits" className="mt-12"><h2 id="limits" className={H2}>Limits</h2>
            {LIMITS.map((g) => (
              <div key={g.title} className="mt-6"><h3 className="text-[18px] font-semibold text-bright">{g.title}</h3>
                <table className="mt-2 w-full max-w-[640px] border-collapse"><tbody>{g.rows.map((r) => <tr key={r.id} className="border-t border-rim/60"><td className={TD}><Rich text={r.what} /></td><td className={`${TD} w-[9.5rem] pr-0 text-right tabular-nums text-bright`}>{r.limit}</td></tr>)}</tbody></table></div>
            ))}
          </section>

          <section aria-labelledby="shortcuts" className="mt-14"><h2 id="shortcuts" className={H2}>Keyboard shortcuts</h2>
            {SHEET.map((g) => (
              <div key={g.where} className="mt-6"><h3 className="text-[18px] font-semibold text-bright">{g.where}</h3>
                <table className="mt-2 w-full max-w-[640px] border-collapse"><tbody>{g.keys.map(([k, v]) => <tr key={k + v} className="border-t border-rim/60"><td className={`${TD} w-[45%]`}><kbd className="font-mono text-[14px] text-bright">{k}</kbd></td><td className={TD}>{v[0].toUpperCase() + v.slice(1)}</td></tr>)}</tbody></table></div>
            ))}
          </section>

          <section aria-labelledby="messages" className="mt-14"><h2 id="messages" className={H2}>Error messages</h2>
            <p className="mt-2 max-w-[62ch]">What the simulator says when your Verilog has a mistake. Always start with the first message, because one mistake often causes the rest.</p>
            {MESSAGES.map((m) => (
              <div key={m.says} className="mt-8 max-w-[66ch]"><h3 className="font-mono text-[15px] text-danger">{m.says}</h3>
                <p className="mt-2"><Rich text={m.means} /></p><p className="mt-2"><Rich text={m.fix} /></p>
                <pre aria-label="Code that causes it" className="mt-3 overflow-x-auto rounded-lg border border-rim bg-shaft p-3 font-mono text-[13px] leading-relaxed text-bright">{m.example}</pre></div>
            ))}
          </section>

          <section aria-labelledby="words" className="mt-14"><h2 id="words" className={H2}>Words</h2>
            <dl className="mt-4 max-w-[66ch] space-y-4">{WORDS.map(([word, meaning]) => <div key={word}><dt className="font-semibold text-bright">{word}</dt><dd><Rich text={meaning} /></dd></div>)}</dl>
          </section>
          <div className="mt-14"><HelpfulBlock target="guide-reference" /></div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
