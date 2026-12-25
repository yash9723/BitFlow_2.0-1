"use client";
/**
 * components/HomePage.tsx — the landing page (mounted by app/page.tsx, which also owns its metadata and structured data). One line of
 * Verilog paints the first screen (components/home/First.tsx) and stays at the top while the page goes down through it: as a waveform,
 * as gates, as a finished chip, on a board. Then bigger things made of gates, where to start, questions, and the way in. Whatever a
 * visitor is invited to open must be open to them without an account, unless the link says it needs one.
 * The path and the questions come from lib/home-path.ts and lib/home-faq.ts, which also feed the page's structured data, so keep
 * rendering every item of both.
 */

import SocialLinks from "@/components/SocialLinks";
import { HOME_FAQ } from "@/lib/home-faq";
import { type HomeFacts, homePath } from "@/lib/home-path";
import { circuitOf, readLine } from "@/lib/home/line";
import { useEffect, useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import { SiteLinks } from "@/components/SiteFooter";
import { useAuth } from "@/hooks/useAuth";
import { First, LineBar } from "@/components/home/First";
import { LineProvider, useLine } from "@/components/home/line";
import Painter from "@/components/home/Painter";
import WhenNear, { Waiting } from "@/components/home/WhenNear";

/** Only pages a visitor can open. The Sandbox shows them what it does; the Arena asks for an account. */
const NAV_LINKS = [
  { label: "Learn", href: "/learn" },
  { label: "Academy", href: "/academy" },
  { label: "Problems", href: "/problems" },
  { label: "Sandbox", href: "/sandbox" },
  { label: "Board Lab", href: "/lab" },
  { label: "Studio", href: "/studio" },
  { label: "Living Chip", href: "/chip" },
];

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const PRIMARY = `inline-block px-6 py-3 rounded-md bg-phosphor text-void text-body font-semibold hover:bg-phosphor-glow transition-colors ${FOCUS}`;

const LINK = `text-pale underline underline-offset-4 decoration-rim hover:text-bright hover:decoration-phosphor transition-colors ${FOCUS}`;

/* ── The Academy's topics ──────────────────────────────────────────────────────────────────────── */
const TOPICS = [
  { title: "Number systems", tags: "binary, hex, BCD" },
  { title: "Boolean algebra", tags: "K-maps, SOP, POS" },
  { title: "Logic gates", tags: "AND, OR, XOR" },
  { title: "Combinational logic", tags: "mux, decoder, adder" },
  { title: "Sequential logic", tags: "flip-flops, latches" },
  { title: "State machines", tags: "Mealy, Moore" },
  { title: "Memory", tags: "RAM, ROM, FIFO" },
  { title: "Timing", tags: "setup, hold, skew" },
];

/** Loaded on its own, so the page's first load doesn't carry the programs. The box keeps its place. */
const CorePreview = dynamic(() => import("@/components/core/CorePreview"), { ssr: false, loading: () => <div className="aspect-[380/416] rounded-xl bg-[#14171c]" /> });
const Chip = dynamic(() => import("@/components/home/Chip"), { ssr: false, loading: Waiting });
const Gates = dynamic(() => import("@/components/home/Gates"), { ssr: false, loading: Waiting });
const Waves = dynamic(() => import("@/components/home/Waves"), { ssr: false, loading: Waiting });
const Picker = dynamic(() => import("@/components/home/Waves").then((m) => m.Picker), { ssr: false, loading: Waiting });
const Board = dynamic(() => import("@/components/home/Board"), { ssr: false, loading: Waiting });
const SumoPreview = dynamic(() => import("@/components/home/Previews").then((m) => m.SumoPreview), { ssr: false, loading: Waiting });

/** A thing that's running, then what it is and the way in. */
function Open({ className, title, children, href, link, live }: { className: string; title: string; children: ReactNode; href: string; link: string; live: ReactNode }) {
  return (
    <div className={className}>
      {live}
      <h3 className="mt-6 text-subhead text-bright">{title}</h3>
      <p className="mt-2 text-body text-pretty text-ghost max-w-[58ch]">{children}</p>
      <p className="mt-3 text-body"><Link href={href} className={LINK}>{link}</Link></p>
    </div>
  );
}

const WRAP = "max-w-[1200px] mx-auto px-6 md:px-10";
const H2 = "font-pixel text-pixel-2 text-balance text-bright sm:text-pixel-3";

/* ── The line, one level down at a time ────────────────────────────────────────────────────────── */

/** One level: what it is in words, then the thing itself across the page. */
function Level({ id, title, children, wide }: { id: string; title: ReactNode; children: ReactNode; wide: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${WRAP} scroll-mt-20 py-16 md:py-20`}>
      <div className="grid gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
        <h2 id={id} className={H2}>{title}</h2>
        <div className="space-y-3 text-body text-pretty text-pale">{children}</div>
      </div>
      <div className="mt-10 md:mt-14">{wide}</div>
    </section>
  );
}

/** Everything here follows the line, so it can't be told in the page's own HTML; the words around it can. */
function Levels() {
  const { line, gates, rest, tap } = useLineGates();
  return (
    <div data-theme="dark" className="bg-void pb-8 text-bright">
      {/* Stays at the top for as long as the page is about the line. */}
      <LineBar />
      <Level id="ticks" title="Every pixel is one tick of the clock"
        wide={<div className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"><WhenNear className="min-h-[225px] lg:min-h-[282px]"><Picker /></WhenNear><WhenNear className="min-h-[232px]"><Waves /></WhenNear></div>}>
        <p>x counts across, y counts down, and t moves on with every picture. This is the same line as a waveform, the way engineers read a circuit. Each run on BitFlow gives you one to step through.</p>
        <p><Link href="/wave" className={LINK}>Solve today&apos;s wave</Link></p>
      </Level>
      <Level id="gates" title={<>That line is <span data-testid="line-gates" className="text-phosphor">{gates}</span> logic gates</>}
        wide={<WhenNear className="min-h-[420px]"><Gates /></WhenNear>}>
        <p>One row for each bit of the answer. A lit wire carries a 1 for the pixel you picked. Change the line and watch it turn into other gates. The other {rest} gates count x, y and t, and aren&apos;t drawn here.</p>
        <p><Link href="/studio" className={LINK}>Draw your own circuit in the Studio</Link></p>
      </Level>
      <Level id="chip" title={tap ? "And this is it as a chip" : "And as a chip"}
        wide={<WhenNear className="min-h-[640px]"><Chip /></WhenNear>}>
        <p>Every bar is a real logic cell in its real place, slowed down so you can see it switch. Designs like this one share the Living Chip, and there&apos;s room on it for yours.</p>
        <p className="flex flex-wrap gap-x-6 gap-y-2"><Link href="/live" className={LINK}>Type Verilog, get a chip</Link><Link href="/chip" className={LINK}>See the whole chip</Link><Link href="/chip/how" className={LINK}>Watch us find one broken cell</Link></p>
      </Level>
      <Level id="board" title="Or put it on a board"
        wide={<WhenNear className="aspect-[1100/734] sm:aspect-[1100/620]"><Board /></WhenNear>}>
        <p>On the Bench your Verilog drives a screen, a speaker or a robot, all in the browser. The Board Lab starts you with one LED, and its lessons show how to put your design on a real FPGA board.</p>
        <p className="flex flex-wrap gap-x-6 gap-y-2"><Link href={`/lab/bench?line=${encodeURIComponent(line)}`} className={LINK}>Open your line on the Bench</Link><Link href="/lab" className={LINK}>Start with one LED</Link></p>
      </Level>
    </div>
  );
}
function useLineGates() { const { line, tap } = useLine(); return { line, tap, ...useMemo(() => { const r = readLine(line); if (!r.ok) return { gates: 0, rest: 0 }; const c = circuitOf(r.expr); return { gates: c.gates.length, rest: c.net.cells.filter((x) => !x.type.startsWith("$_DFF")).length - c.gates.length }; }, [line]) }; }

/** The way in, on the visitor's own picture. */
function Way() {
  const { touched } = useLine();
  return (
    <section data-theme="dark" className="relative isolate flex min-h-[70svh] flex-col justify-end bg-void text-bright">
      <div className="absolute inset-0 -z-10"><Painter again /></div>
      <h2 className="mt-24 font-pixel text-pixel-3 sm:text-pixel-4 lg:text-pixel-6">
        <span className="block w-fit whitespace-nowrap bg-void pl-6 pr-7 pt-5 md:pl-10 lg:pr-9">{touched ? "You made this." : "One line did this."}</span>
        <span className="block w-fit whitespace-nowrap bg-void pl-6 pr-7 pt-2 md:pl-10 lg:pr-9">Now build more.</span>
      </h2>
      <div className="flex w-full flex-col gap-x-14 gap-y-6 bg-void px-6 pb-12 pt-8 md:px-10 lg:flex-row lg:items-center">
        <p className="max-w-[52ch] text-lead text-pretty text-pale">A free account runs and grades your Verilog, saves your work and keeps your place. There&apos;s nothing to install.</p>
        <Link href="/login?mode=register" className={`w-fit shrink-0 ${PRIMARY}`}>Create a free account</Link>
      </div>
    </section>
  );
}

export default function LandingPage({ facts }: { facts: HomeFacts }) {
  const path = homePath(facts);
  const { user, loading } = useAuth();   // the full page renders while loading so crawlers and link previews see it
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  if (user) {
    return (
      <div className="min-h-screen bg-void text-bright flex items-center justify-center">
        <span className="text-ghost text-sm">
          <span className="text-phosphor">►</span> booting bitflow
          <span className="animate-blink">_</span>
        </span>
      </div>
    );
  }

  return (
    <LineProvider>
    <main className="min-h-screen bg-void text-bright font-ui overflow-x-clip selection:bg-phosphor/30">
      <nav className="relative z-20 grid grid-cols-[1fr_auto_1fr] items-center px-6 py-4 border-b border-rim/50 bg-void/80 backdrop-blur-md">
        <Link href="/" className={`justify-self-start flex items-center gap-2 ${FOCUS}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bitflow_logo_64.png" alt="" className="w-8 h-8 object-contain" />
          <span className="font-bold text-lg text-bright">BitFlow</span>
        </Link>
        <div className="hidden md:flex items-center gap-6 lg:gap-8 text-body text-ghost justify-self-center">
          {NAV_LINKS.map((link) => (
            <Link key={link.label} href={link.href} className={`hover:text-bright transition-colors ${link.href === "/chip" ? "max-lg:hidden" : ""} ${FOCUS}`}>{link.label}</Link>
          ))}
        </div>
        <Link href="/login" className={`col-start-3 justify-self-end px-4 py-2 rounded-md border border-rim text-body text-pale hover:text-bright hover:border-muted transition-colors ${FOCUS}`}>
          Sign in
        </Link>
      </nav>

      <First />
      <Levels />

      <div className="border-t border-rim/60">
        <Level id="own" title="Now write your own"
          wide={<Link href="/sandbox" className={`block overflow-hidden rounded-lg border border-rim transition-colors hover:border-muted ${FOCUS}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sandbox/wave.webp" width={1920} height={1093} loading="lazy" alt="The Sandbox: nine lines of Verilog, their test, and the waveform of the run, where a light's brightness climbs and falls twice" className="h-auto w-full object-cover object-[0%_100%] max-md:h-[340px]" />
          </Link>}>
          <p>Nine lines make a light breathe in and out. In the Sandbox you write them, run them, step through the wave, prove the brightness never jumps, and lay them out as a chip on SkyWater&apos;s 130 nm process. It&apos;s free, and it needs an account.</p>
          <p><Link href="/sandbox" className={LINK}>See what the Sandbox does</Link></p>
        </Level>
      </div>

      <section aria-labelledby="open-title" className={`${WRAP} py-20 border-t border-rim/60`}>
        <h2 id="open-title" className={H2}>Bigger things made of gates</h2>
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-16">
          <Open className="lg:col-span-7" title="Two robots, each run by a circuit" href="/sumo" link="Build one and fight ours"
            live={<WhenNear className="min-h-[420px] sm:min-h-[505px]"><SumoPreview /></WhenNear>}>
            In Gate Sumo your Verilog reads a robot&apos;s sensors and drives its wheels, a hundred times a second. These are
            ours, fighting on your screen from their gates alone.
          </Open>
          <Open className="lg:col-span-5" title="Build a CPU, then play Snake on it" href="/core" link="Take the controls"
            live={<WhenNear className="aspect-[380/440] max-w-[430px]"><CorePreview /></WhenNear>}>
            Snake in RISC-V assembly, on a processor that starts out as software. Each step of the track swaps in a piece
            of hardware you designed, down to the last gate.
          </Open>
        </div>
      </section>

      {/* The path: where to start and where it leads. The same list is in the page's structured data (app/page.tsx). */}
      <section aria-labelledby="path-title" className={`${WRAP} py-20 md:py-28 border-t border-rim/60`}>
        <div className="grid gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
          <h2 id="path-title" className={H2}>Never written Verilog? Start here</h2>
          <p className="text-body text-pretty text-pale">You don&apos;t need to know what a gate is. The Academy starts at what a bit is, and each step leans on the one before it.</p>
        </div>
        <ol className="mt-12 divide-y divide-rim/60 border-y border-rim/60">
          {path.map((step, i) => (
            <li key={step.title}>
              <Link href={step.href} className={`group grid gap-x-14 gap-y-2 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] ${FOCUS}`}>
                <span className="flex items-baseline gap-4"><span className="w-4 font-mono text-small text-dim">{i + 1}</span><span className="text-heading-sm text-bright transition-colors group-hover:text-phosphor">{step.title}</span></span>
                <span className="pl-8 text-body text-ghost lg:pl-0">{step.body}</span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-[80ch] text-body leading-[1.9] text-ghost">In the Academy: {TOPICS.map((t, i) => <span key={t.title}>{i ? ", " : ""}<Link href="/academy" className={LINK}>{t.title.toLowerCase()}</Link> ({t.tags})</span>)}.{" "}
          Or <Link href="/academy/roadmap" className={LINK}>see the VLSI career roadmap</Link>.</p>
      </section>

      {/* Questions people ask: the same list feeds the FAQPage data in app/page.tsx */}
      <section aria-labelledby="faq-title" className={`${WRAP} py-20 grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-x-16 gap-y-8 border-t border-rim/60`}>
        <h2 id="faq-title" className={H2}>Questions</h2>
        <div className="divide-y divide-rim/60 border-y border-rim/60">
          {HOME_FAQ.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className={`cursor-pointer list-none flex items-center justify-between gap-4 text-lead text-bright ${FOCUS}`}>
                {f.q}
                <span aria-hidden className="text-phosphor text-xl leading-none group-open:rotate-45 transition-transform">+</span>
              </summary>
              <p className="mt-3 text-body text-pretty text-ghost max-w-[68ch]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <Way />

      <footer className="border-t border-rim/50">
        <div className={`${WRAP} py-12 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-10`}>
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="text-body text-pale">Follow BitFlow</span>
              <SocialLinks />
            </div>
            <p className="text-small text-ghost">© 2026 BitFlow. All rights reserved.</p>
            <p className="text-small text-ghost">
              Designed by{" "}
              <a href="https://www.linkedin.com/company/naviel-corporation/?viewAsMember=true" target="_blank" rel="noopener noreferrer" className={`text-phosphor hover:underline ${FOCUS}`}>
                NAVIEL Advanced Engineering &amp; Technology
              </a>
            </p>
          </div>
          <SiteLinks />
        </div>
      </footer>
    </main>
    </LineProvider>
  );
}
