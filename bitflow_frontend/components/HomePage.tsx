"use client";
/**
 * components/HomePage.tsx — the landing page (mounted by app/page.tsx, which also owns its metadata and
 * structured data). Top to bottom: a finished chip tile running beside its Verilog, four things to open without an
 * account (each running here too), what you work with, the learning path, the Academy's topics as the pins of a
 * chip, questions, and the way in. A visitor's first button that isn't "sign up" must lead somewhere open to them.
 * The path and the questions come from lib/home-path.ts and lib/home-faq.ts, which also feed the page's
 * structured data, so keep rendering every item of both.
 */

import SocialLinks from "@/components/SocialLinks";
import { HOME_FAQ } from "@/lib/home-faq";
import { type HomeFacts, homePath } from "@/lib/home-path";
import { SITE_TAGLINE } from "@/lib/site";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import { SiteLinks } from "@/components/SiteFooter";
import { useAuth } from "@/hooks/useAuth";
import AsciiChips from "@/components/AsciiChips";
import WhenNear, { Waiting } from "@/components/home/WhenNear";
import type { HomeTile } from "@/lib/chip/home";

/** Only pages a visitor can open: the Sandbox and the Arena ask for an account. */
const NAV_LINKS = [
  { label: "Learn", href: "/learn" },
  { label: "Academy", href: "/academy" },
  { label: "Problems", href: "/problems" },
  { label: "Board Lab", href: "/lab" },
  { label: "Studio", href: "/studio" },
  { label: "Living Chip", href: "/chip" },
];

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const PRIMARY = `inline-block px-6 py-3 rounded-md bg-phosphor text-void text-body font-semibold hover:bg-phosphor-glow transition-colors ${FOCUS}`;

const LINK = `text-pale underline underline-offset-4 decoration-rim hover:text-bright hover:decoration-phosphor transition-colors ${FOCUS}`;

/* ── The bench: a short design, and the chip it became, running ─────────────────────────────────── */

const CODE_TOKEN = /(\b(?:module|endmodule|input|output|reg|always|posedge|assign|if|else)\b|\b\d+\b)/;

/** Verilog with its keywords and numbers picked out. */
function Code({ source }: { source: string }) {
  return (
    <pre className="font-mono text-small leading-[1.7] text-pale overflow-x-auto">
      <code>
        {source.split(CODE_TOKEN).map((part, i) =>
          i % 2 === 0 ? part : <span key={i} className={/^\d/.test(part) ? "text-warn" : "text-phosphor"}>{part}</span>,
        )}
      </code>
    </pre>
  );
}

function Bench({ tiles }: { tiles: HomeTile[] }) {
  const [picked, setPicked] = useState(0);
  const example = tiles[picked];
  return (
    // Dark in either site theme: the code and the chip are drawn for a dark panel.
    <div data-theme="dark" className="rounded-lg border border-rim bg-pit text-bright overflow-hidden">
      <div className="flex gap-1 border-b border-rim bg-shaft px-2 pt-2 overflow-x-auto">
        {tiles.map((e, i) => (
          <button
            key={e.id}
            type="button"
            aria-pressed={i === picked}
            onClick={() => setPicked(i)}
            className={`shrink-0 px-4 py-2 rounded-t-md font-mono text-caption transition-colors ${FOCUS} ${
              i === picked ? "bg-pit text-bright border border-rim border-b-pit -mb-px" : "text-ghost hover:text-bright border border-transparent"
            }`}
          >
            {e.tab}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[5fr_7fr]">
        <div className="p-5 md:p-7 border-b lg:border-b-0 lg:border-r border-rim">
          <Code source={example.code} />
        </div>
        <div className="p-5 md:p-7 flex min-h-[440px] items-center">
          <LiveTile key={example.id} tile={example.tile} name={example.tab} start={example.start} tip={example.tip} />
        </div>
      </div>
    </div>
  );
}

/* ── What you work with ────────────────────────────────────────────────────────────────────────── */
const TOOLS = [
  {
    title: "A Verilog IDE in your browser",
    body: "Write, compile and simulate without leaving the page. There is no Vivado or ModelSim to install: open a problem and start typing.",
  },
  {
    title: "A waveform for every run",
    body: "Each simulation produces a waveform you can step through, so you can inspect signals and find the cycle where things went wrong.",
  },
  {
    title: "A path that builds on itself",
    body: "From number systems to state machines, each Academy chapter leans on the one before it, with problems tied to every concept.",
  },
];

/* ── The Academy's topics, as the eight pins of a chip (1 to 4 down the left, 5 to 8 up the right) ── */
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

function Pin({ n, side }: { n: number; side: "left" | "right" }) {
  const topic = TOPICS[n - 1];
  return (
    <li>
      <Link
        href="/academy"
        className={`group flex items-center gap-3 ${side === "left" ? "md:flex-row-reverse md:text-right" : ""} ${FOCUS}`}
      >
        <span aria-hidden className="h-2.5 w-6 shrink-0 bg-phosphor-dim group-hover:bg-phosphor-glow transition-colors" />
        <span className="font-mono text-caption text-dim w-4 shrink-0">{n}</span>
        <span>
          <span className="block text-lead text-bright group-hover:text-phosphor transition-colors">{topic.title}</span>
          <span className="block text-small text-ghost">{topic.tags}</span>
        </span>
      </Link>
    </li>
  );
}

function Pinout({ chapters }: { chapters: number }) {
  const pins = "flex flex-col justify-between gap-6 md:py-6";
  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-y-6">
      <ol className={pins}>{[1, 2, 3, 4].map((n) => <Pin key={n} n={n} side="left" />)}</ol>
      <div aria-hidden className="hidden md:flex relative w-44 lg:w-56 flex-col items-center justify-center rounded-md border border-rim bg-shaft">
        <span className="absolute top-0 left-1/2 -translate-x-1/2 h-4 w-8 rounded-b-full border border-t-0 border-rim bg-void" />
        <span className="absolute top-5 left-4 h-2 w-2 rounded-full bg-warn" />
        <span className="font-pixel text-pixel-2 text-pale">ACADEMY</span>
        <span className="mt-2 font-mono text-caption text-dim">{chapters} chapters</span>
      </div>
      <ol start={5} className={`${pins} md:flex-col-reverse`}>{[5, 6, 7, 8].map((n) => <Pin key={n} n={n} side="right" />)}</ol>
    </div>
  );
}

/** Loaded on its own, so the page's first load doesn't carry the programs. The box keeps its place. */
const CorePreview = dynamic(() => import("@/components/core/CorePreview"), { ssr: false, loading: () => <div className="aspect-[380/416] rounded-xl bg-[#14171c]" /> });
const LiveTile = dynamic(() => import("@/components/home/LiveTile"), { ssr: false, loading: () => <p className="w-full text-center text-small text-ghost">Powering up the chip…</p> });
const SumoPreview = dynamic(() => import("@/components/home/Previews").then((m) => m.SumoPreview), { ssr: false, loading: Waiting });
const WavePreview = dynamic(() => import("@/components/home/Previews").then((m) => m.WavePreview), { ssr: false, loading: Waiting });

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
const H2 = "text-heading-sm md:text-heading text-balance text-bright";

export default function LandingPage({ facts, tiles }: { facts: HomeFacts; tiles: HomeTile[] }) {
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

  // Only counts that were read: the problem count needs the database.
  const counts = [
    ...(facts.problems ? [`${facts.problems} practice problems`] : []),
    `${facts.chapters} Academy chapters`,
    `${facts.lessons} Board Lab lessons`,
  ].join(", ");

  return (
    <main className="min-h-screen bg-void text-bright font-ui overflow-x-hidden selection:bg-phosphor/30">
      <nav className="relative z-20 grid grid-cols-[1fr_auto_1fr] items-center px-6 py-4 border-b border-rim/50 bg-void/80 backdrop-blur-md">
        <Link href="/" className={`justify-self-start flex items-center gap-2 ${FOCUS}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bitflow_logo_64.png" alt="" className="w-8 h-8 object-contain" />
          <span className="font-bold text-lg text-bright">BitFlow</span>
        </Link>
        <div className="hidden md:flex items-center gap-6 lg:gap-8 text-body text-ghost justify-self-center">
          {NAV_LINKS.map((link) => (
            <Link key={link.label} href={link.href} className={`hover:text-bright transition-colors ${FOCUS}`}>{link.label}</Link>
          ))}
        </div>
        <Link href="/login" className={`justify-self-end px-4 py-2 rounded-md border border-rim text-body text-pale hover:text-bright hover:border-muted transition-colors ${FOCUS}`}>
          Sign in
        </Link>
      </nav>

      {/* Hero: the claim, then the thing itself. Chips drift in the space to the right of the words and pass under the bench. */}
      <div className="relative">
        <AsciiChips className="absolute inset-0 opacity-25 [mask-image:linear-gradient(90deg,transparent_52%,black_76%)]" />
        <section className={`relative z-10 ${WRAP} pt-10 md:pt-12 pb-20`}>
          {/* One line from lg up, also in the fallback font: wrapping until the pixel font arrives would move the whole page. */}
          <h1 className="font-pixel text-pixel-3 sm:text-pixel-4 lg:whitespace-nowrap text-bright">
            {SITE_TAGLINE}.
          </h1>
          {/* Beside each other from lg up, so the running chip below is on a laptop's first screen. */}
          <div className="mt-6 flex flex-col gap-x-12 gap-y-7 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-lead text-pretty text-pale max-w-[58ch]">
              BitFlow is an online Verilog and SystemVerilog simulator and learning platform for RTL design,
              verification and digital electronics: write, simulate and debug right in your browser, with nothing to install.
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/login?mode=register" className={PRIMARY}>Create a free account</Link>
              <Link href="/lab/bench" className={`text-body ${LINK}`}>Write some Verilog without one</Link>
            </div>
          </div>
          <div className="mt-10">
            <Bench tiles={tiles} />
            <p className="mt-4 text-body text-pretty text-ghost max-w-[78ch]">
              That code, as a finished chip layout on SkyWater&apos;s 130 nm process. Each bar is a real logic cell in its real
              place, and your browser is simulating all of them now.{" "}
              <Link href="/chip" className={LINK}>See the whole chip</Link>
            </p>
          </div>
        </section>
      </div>

      <section aria-labelledby="open-title" className={`${WRAP} py-20 border-t border-rim/60`}>
        <h2 id="open-title" className={H2}>Open any of these now, no account needed</h2>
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
          <Open className="lg:col-span-7" title="Today&apos;s wave" href="/wave" link="Solve it"
            live={<WhenNear className="min-h-[230px] lg:min-h-[292px]"><WavePreview /></WhenNear>}>
            One line of Verilog draws y. You get six tries to find it, and everyone gets the same puzzle until midnight UTC.
          </Open>
          <Open className="lg:col-span-5" title="A bench with a screen, a speaker and a robot" href="/lab/bench" link="Run it"
            live={
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/home/bench.webp" width={1100} height={734} loading="lazy" alt="A 3D FPGA board wired to a small screen showing coloured rings, and to a knob" className="w-full h-auto rounded-xl border border-rim" />
            }>
            Wire parts to your own ports and press run. Your Verilog becomes gates in the browser, and they draw every
            pixel on that screen.
          </Open>
        </div>
      </section>

      <section className={`${WRAP} py-20 grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-x-16 gap-y-8 border-t border-rim/60`}>
        <div>
          <h2 className={H2}>What you work with</h2>
          <p className="mt-3 text-body text-ghost">{counts}.</p>
        </div>
        <dl className="divide-y divide-rim/60">
          {TOOLS.map((tool) => (
            <div key={tool.title} className="py-6 first:pt-0 last:pb-0 grid grid-cols-1 sm:grid-cols-[1fr_1.4fr] gap-x-10 gap-y-2">
              <dt className="text-subhead text-bright">{tool.title}</dt>
              <dd className="text-body text-ghost">{tool.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* The path: where to start and where it leads. The same list is in the page's structured data (app/page.tsx). */}
      <section aria-labelledby="path-title" className={`${WRAP} py-20 border-t border-rim/60`}>
        <h2 id="path-title" className={H2}>From your first bit to a verified design</h2>
        <ol className="mt-12 grid grid-cols-1 md:grid-cols-5">
          {path.map((step, i) => (
            <li key={step.title} className="relative border-l md:border-l-0 md:border-t border-rim pl-6 md:pl-0 md:pr-6 pb-8 md:pb-0 md:pt-7">
              <span aria-hidden className="absolute -left-[5px] top-0 md:left-0 md:-top-[5px] h-[9px] w-[9px] bg-phosphor" />
              <Link href={step.href} className={`group block ${FOCUS}`}>
                <span className="font-mono text-caption text-dim">{i + 1}</span>
                <span className="block text-subhead text-bright mt-1 mb-2 group-hover:text-phosphor transition-colors">{step.title}</span>
                <span className="block text-body text-ghost">{step.body}</span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-body">
          <Link href="/academy/roadmap" className={LINK}>
            See the VLSI career roadmap
          </Link>
        </p>
      </section>

      <section aria-labelledby="topics-title" className={`${WRAP} py-20 border-t border-rim/60`}>
        <h2 id="topics-title" className={H2}>What the Academy covers</h2>
        <p className="mt-3 mb-10 text-body text-ghost max-w-[58ch]">Eight areas, in the order they build on each other. Every one opens the Academy.</p>
        <Pinout chapters={facts.chapters} />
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

      <section className={`${WRAP} py-24 border-t border-rim/60`}>
        <h2 className="font-pixel text-pixel-3 sm:text-pixel-4 text-bright max-w-[14ch]">Ready to compile your first design?</h2>
        <p className="mt-6 mb-8 text-lead text-pretty text-pale max-w-[52ch]">
          Make an account and write Verilog in your browser. There is nothing to install and nothing to wait for.
        </p>
        <Link href="/login?mode=register" className={PRIMARY}>Create a free account</Link>
      </section>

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
  );
}
