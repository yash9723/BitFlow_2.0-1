/**
 * components/sandbox/SandboxWindow.tsx — what a visitor sees at /sandbox (app/sandbox/layout.tsx): what the Sandbox does, shown with
 * pictures of real sessions, and the way in. Using it needs an account. Every claim here has a task in content/guide/sandbox.ts, which
 * is run as a test, so keep the two in step. The pictures are real sessions with one small design, a light that breathes in and out.
 */
import Link from "next/link";
import GoOn from "@/components/sandbox/GoOn";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { SITE_URL, breadcrumbs, jsonLd } from "@/lib/site";

export const SANDBOX_ABOUT = "Write Verilog, SystemVerilog or VHDL in your browser, simulate it, step through the waveform, see the gates, prove it correct and lay it out as a chip. Free, with nothing to install.";
const JOIN = "/login?mode=register&next=%2Fsandbox", IN = "/login?next=%2Fsandbox";
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const LINK = `text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`;

/** `phone`: how tall the picture is on a phone, where it's zoomed in, and which part of it stays in view. */
const SHOWN: { pic: string; w: number; h: number; phone: string; code?: string; alt: string; title: string; text: string; guide: string; link: string }[] = [
  { pic: "wave", w: 1920, h: 1093, phone: "max-md:h-[340px] object-[0%_100%]", alt: "A design and its test side by side, with the waveform of the run underneath", title: "Write it, run it, read the wave", guide: "read-a-waveform", link: "How to read a waveform",
    text: "Your design and its test sit side by side. Press Run and the waveform opens below them. Use Verilog, SystemVerilog or VHDL, and write tests in Python if you'd rather." },
  { pic: "debug", w: 1600, h: 267, phone: "max-md:h-[190px] object-[59%_50%]", alt: "The debugger stopped at one moment, with each signal's value beside its line of code", title: "Step through time", guide: "debugger", link: "How the debugger works",
    text: "Stop at any moment and see what every signal was, next to the line of code that set it. Go back a step when you've gone too far." },
  { pic: "prove", w: 1400, h: 221, code: "// The brightness never jumps by more than one step.\nassert (level - $past(level) + 4'd1 <= 4'd2);", phone: "max-md:h-[130px] object-[0%_50%]", alt: "The result of a proof that a rule can never be broken", title: "Prove it, don't just test it", guide: "prove-it", link: "How to prove a design",
    text: "A test only tries the cases you thought of. Write the rule your design must keep, and the Sandbox looks for any way to break it. If there is one, you get the waveform that shows it." },
  { pic: "chip", w: 1400, h: 911, phone: "max-md:h-[330px] object-[50%_50%]", alt: "The finished layout of the design, with its cells and wires", title: "Turn it into a chip", guide: "chip-numbers", link: "How chip layout works",
    text: "Press Lay out. OpenROAD places every cell and draws every wire on SkyWater's 130 nm process, and the result is checked against the factory's rules. A small design takes about a minute and a half. You get up to ten layouts a day, free." },
];
const ALSO: [string, string][] = [
  ["See your design as gates", "see-the-gates"], ["Watch a chip follow your code", "live-chip-beside-your-code"], ["Try it on a virtual board", "virtual-board"], ["Check signals that cross between clocks", "clock-crossings"], ["Check that a change kept the behaviour", "same-behaviour"],
  ["Keep several tests and run them all", "regression-tests"], ["Get a testbench written for you", "generate-a-testbench"], ["Work on it together, live", "work-in-pairs"], ["Share it with a link", "share-a-link"],
];

function Join() {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Link href={JOIN} className={`inline-block rounded-md bg-phosphor px-6 py-3 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow ${FOCUS}`}>Create a free account</Link>
      <Link href={IN} className={`text-body ${LINK}`}>I have one, sign in</Link>
    </div>
  );
}

export default function SandboxWindow() {
  const schema = { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "BitFlow Sandbox", description: SANDBOX_ABOUT, url: `${SITE_URL}/sandbox`, applicationCategory: "DeveloperApplication", operatingSystem: "Any (runs in a web browser)", offers: { "@type": "Offer", price: 0, priceCurrency: "INR" } };
  return (
    <div className="min-h-screen bg-void font-ui text-bright">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs([["Sandbox", "/sandbox"]])) }} />
      <GoOn />
      <SiteHeader />
      <main className="mx-auto max-w-[1200px] px-6 pb-24 pt-12 md:px-10 md:pt-16">
        <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3 lg:text-pixel-4">An online Verilog simulator that goes all the way to a chip</h1>
        <div className="mt-7 flex flex-col gap-x-14 gap-y-7 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-[560px] text-lead text-pretty text-pale">The Sandbox is a whole chip-design desk in a browser tab: write, simulate, debug, prove and lay out. There&apos;s nothing to install.</p>
          <Join />
        </div>
        <ol className="mt-14 space-y-20 md:space-y-28">
          {SHOWN.map((s, i) => (
            <li key={s.pic}>
              <div className="grid gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <h2 className="font-pixel text-pixel-2 text-balance">{s.title}</h2>
                <div className="max-w-[62ch] text-body">
                  <p className="text-pretty text-pale">{s.text}</p>
                  <p className="mt-3"><Link href={`/guide/sandbox#${s.guide}`} className={LINK}>{s.link}</Link></p>
                </div>
              </div>
              <div className="mt-8 overflow-hidden rounded-lg border border-rim bg-pit">
                {s.code && <pre className="no-ligatures whitespace-pre-wrap border-b border-rim px-4 py-4 font-mono text-[13px] leading-relaxed text-pale md:px-6 md:text-[15px]">{s.code}</pre>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/sandbox/${s.pic}.webp`} width={s.w} height={s.h} loading={i ? "lazy" : undefined} alt={s.alt} className={`h-auto w-full object-cover ${s.phone}`} />
              </div>
            </li>
          ))}
        </ol>
        <section aria-labelledby="also" className="mt-20 border-t border-rim/60 pt-14 md:mt-28">
          <h2 id="also" className="font-pixel text-pixel-2">Also in there</h2>
          <ul className="mt-7 grid gap-x-14 gap-y-3 text-body sm:grid-cols-2">{ALSO.map(([what, id]) => <li key={id}><Link href={`/guide/sandbox#${id}`} className={LINK}>{what}</Link></li>)}</ul>
        </section>
        <section className="mt-20 border-t border-rim/60 pt-14 md:mt-28">
          <h2 className="font-pixel text-pixel-2 sm:text-pixel-3">There&apos;s a working design waiting</h2>
          <p className="mb-8 mt-5 max-w-[56ch] text-lead text-pretty text-pale">An account is free, and it keeps your designs. When you arrive, a small counter and its test are already in the editor. Press Run.</p>
          <Join />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
