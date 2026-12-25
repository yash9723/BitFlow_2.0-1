/**
 * components/sandbox/SandboxWindow.tsx — what a visitor sees at /sandbox (app/sandbox/layout.tsx): what the Sandbox does, shown with
 * pictures of real sessions, and the way in. Using it needs an account. Every claim here has a task in content/guide/sandbox.ts, which
 * is run as a test, so keep the two in step. The pictures come from private/sandboxfilm.ts, all of one small design.
 */
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { SITE_URL, breadcrumbs, jsonLd } from "@/lib/site";

export const SANDBOX_ABOUT = "Write Verilog, SystemVerilog or VHDL in your browser, simulate it, step through the waveform, see the gates, prove it correct and lay it out as a chip. Free, with nothing to install.";
const JOIN = "/login?mode=register&next=%2Fsandbox", IN = "/login?next=%2Fsandbox";
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const LINK = `text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`;

const SHOWN: { pic: string; alt: string; title: string; text: string; guide: string; link: string }[] = [
  { pic: "wave", alt: "A design and its test side by side, with the waveform of the run underneath", title: "Write it, run it, read the wave", guide: "read-a-waveform", link: "How to read a waveform",
    text: "Your design and its test sit side by side. Press Run and the waveform opens below them. Use Verilog, SystemVerilog or VHDL, and write tests in Python if you'd rather." },
  { pic: "debug", alt: "The debugger stopped at one moment, with each signal's value beside its line of code", title: "Step through time", guide: "debugger", link: "How the debugger works",
    text: "Stop at any moment and see what every signal was, next to the line of code that set it. Go back a step when you've gone too far." },
  { pic: "prove", alt: "The result of a proof that a rule can never be broken", title: "Prove it, don't just test it", guide: "prove-it", link: "How to prove a design",
    text: "A test only tries the cases you thought of. Write the rule your design must keep, and the Sandbox looks for any way to break it. If there is one, you get the waveform that shows it." },
  { pic: "chip", alt: "The finished layout of the design, with its cells and wires", title: "Turn it into a chip", guide: "chip-numbers", link: "How chip layout works",
    text: "Press Lay out. Open-source chip tools place every cell and draw every wire on SkyWater's 130 nm process, then check the result against the factory's rules. You get ten layouts a day, free." },
];
const ALSO: [string, string][] = [
  ["See your design as gates", "see-the-gates"], ["Try it on a virtual board", "virtual-board"], ["Check signals that cross between clocks", "clock-crossings"], ["Check that a change kept the behaviour", "same-behaviour"],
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
      <SiteHeader />
      <main className="mx-auto max-w-[1200px] px-6 pb-24 pt-12 md:px-10 md:pt-16">
        <h1 className="font-pixel text-pixel-2 text-balance sm:text-pixel-3 lg:text-pixel-4">An online Verilog simulator that goes all the way to a chip</h1>
        <div className="mt-7 flex flex-col gap-x-14 gap-y-7 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-[560px] text-lead text-pretty text-pale">The Sandbox is a whole chip-design desk in a browser tab: write, simulate, debug, prove and lay out. There&apos;s nothing to install.</p>
          <Join />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sandbox/wave.webp" width={1600} height={1000} alt={SHOWN[0].alt} className="mt-12 h-auto w-full rounded-lg border border-rim" />
        <ol className="mt-20 space-y-20 md:mt-28 md:space-y-28">
          {SHOWN.map((s, i) => (
            <li key={s.pic} className={`grid items-center gap-x-14 gap-y-7 ${i ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : ""}`}>
              <div className={i ? "" : "max-w-[62ch]"}>
                <h2 className="font-pixel text-pixel-2 text-balance">{s.title}</h2>
                <p className="mt-4 text-body text-pretty text-pale">{s.text}</p>
                <p className="mt-3 text-body"><Link href={`/guide/sandbox#${s.guide}`} className={LINK}>{s.link}</Link></p>
              </div>
              {/* The first picture is at the top of the page already. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i > 0 && <img src={`/sandbox/${s.pic}.webp`} width={1600} height={1000} loading="lazy" alt={s.alt} className="h-auto w-full rounded-lg border border-rim" />}
            </li>
          ))}
        </ol>
        <section aria-labelledby="also" className="mt-20 border-t border-rim/60 pt-14 md:mt-28">
          <h2 id="also" className="font-pixel text-pixel-2">Also in there</h2>
          <ul className="mt-7 grid gap-x-14 gap-y-3 text-body sm:grid-cols-2">{ALSO.map(([what, id]) => <li key={id}><Link href={`/guide/sandbox#${id}`} className={LINK}>{what}</Link></li>)}</ul>
        </section>
        <section className="mt-20 border-t border-rim/60 pt-14 md:mt-28">
          <h2 className="font-pixel text-pixel-2 sm:text-pixel-3">Your first run takes about a minute</h2>
          <p className="mb-8 mt-5 max-w-[56ch] text-lead text-pretty text-pale">An account is free, and it keeps your designs. A small counter and its test are waiting in the editor when you arrive.</p>
          <Join />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
