/**
 * app/about/page.tsx — About BitFlow, laid out like a datasheet: a hero, live key figures (refreshed hourly), then
 * numbered sections: mission, founders, what you can build, the toolchain it runs on, and where to follow us.
 * Metadata is in app/about/layout.tsx.
 */
import Image from "next/image";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SocialLinks from "@/components/SocialLinks";
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";

export const revalidate = 3600;

const FOUNDERS = [
  { name: "Abhilash Joyeal Uppalaguptha", photo: "/Abhilash Joyeal Uppalaguptha.jpeg", crop: "" },
  { name: "Yash Roop Pynni", photo: "/Yash Roop Pynni.jpeg", crop: "" },
  { name: "Nyamatulla Khan", photo: "/Nyamatulla Khan.webp", crop: "scale-[1.6] origin-[50%_20%]" },
];

const BUILD = [
  { href: "/sandbox", title: "Sandbox IDE", blurb: "Write Verilog or SystemVerilog, simulate it and read the waveforms, all in the browser." },
  { href: "/studio", title: "Studio", blurb: "Circuit editor, transistor lab, FSM designer, timing diagrams, K-maps and more." },
  { href: "/learn", title: "Learning path", blurb: "From logic gates to pipelines, one step at a time, with lessons and practice." },
  { href: "/academy", title: "Academy", blurb: "Chapters with interactive figures and short animations." },
  { href: "/arena", title: "Arena", blurb: "Problems graded against hidden testbenches, with mock interviews and contests." },
  { href: "/explore", title: "Explore", blurb: "Designs other learners shared: open them, run them and fork them." },
  { href: "/flash", title: "Flash a board", blurb: "Synthesise your design and program a real FPGA from the browser." },
];

async function figures() {
  try {
    const [learners, problems, accepted, designs] = await publicRead("people", ["about"], () => Promise.all([
      prisma.user.count(),
      prisma.question.count({ where: { archived: false } }),
      prisma.submission.count({ where: { accepted: true } }),
      prisma.sharedDesign.count({ where: { public: true, removedAt: null } }),
    ]));
    return [
      { label: "Learners", value: learners },
      { label: "Problems", value: problems },
      { label: "Accepted solutions", value: accepted },
      { label: "Public designs", value: designs },
    ];
  } catch {
    return null;   // no database (a build, a test): leave the strip out
  }
}

function Section({ n, id, title, children }: { n: number; id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-h`} className="grid grid-cols-1 md:grid-cols-[180px_minmax(0,1fr)] gap-x-12 gap-y-4 border-t border-rim py-14">
      <div className="md:sticky md:top-24 md:self-start">
        <p className="font-term text-[12px] tabular-nums text-phosphor">{String(n).padStart(2, "0")}</p>
        <h2 id={`${id}-h`} className="font-serif text-[26px] leading-tight text-bright">{title}</h2>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

const PROSE = "space-y-4 text-[15px] leading-relaxed text-pale max-w-[62ch]";
const A = "text-phosphor hover:underline";

export default async function AboutPage() {
  const figs = await figures();
  return (
    <main className="relative min-h-screen bg-void text-bright overflow-x-hidden">
      <SiteHeader />

      <div className="max-w-6xl mx-auto px-6">
        <header className="pt-20 pb-14">
          <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">About</p>
          <h1 className="mt-3 font-serif text-[44px] sm:text-[60px] leading-[1.04] text-bright max-w-[16ch]">
            Hardware design, straight from your <span className="text-phosphor">browser</span>.
          </h1>
          <p className="mt-6 text-[17px] leading-relaxed text-pale max-w-[58ch]">
            BitFlow is an all-in-one platform designed to make Verilog and SystemVerilog accessible directly from your browser.
            No cumbersome toolchains, no waiting for heavy IDEs to load: just instant compilation and simulation.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/sandbox" className="inline-flex items-center rounded-lg bg-phosphor px-5 py-2.5 text-[13px] font-semibold text-void hover:bg-phosphor-glow transition-colors">Launch Sandbox</Link>
            <Link href="#follow" className="inline-flex items-center rounded-lg border border-rim px-5 py-2.5 text-[13px] text-bright hover:border-phosphor/50 transition-colors">Follow BitFlow</Link>
          </div>
        </header>

        {figs && (
          <dl aria-label="BitFlow in numbers" className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-rim rounded-xl border border-rim bg-pit/40 overflow-hidden mb-14">
            {figs.map((f) => (
              <div key={f.label} className="px-5 py-5">
                <dt className="font-term text-[10.5px] uppercase tracking-[0.16em] text-dim">{f.label}</dt>
                <dd className="mt-2 font-mono text-[32px] leading-none tabular-nums text-bright">{f.value.toLocaleString("en")}</dd>
              </div>
            ))}
          </dl>
        )}

        <Section n={1} id="mission" title="Mission">
          <div className={PROSE}>
            <p>
              Our mission is to democratize digital electronics and hardware description languages by bringing powerful, modern web
              technologies to the traditionally complex world of RTL design.
            </p>
            <p>
              Whether you are a student writing your first logic gate or an experienced engineer prototyping a complex state machine,
              BitFlow aims to provide the fastest, most frictionless path from idea to functional simulation.
            </p>
          </div>
        </Section>

        <Section n={2} id="founders" title="Founders">
          <p className={`${PROSE} mb-8`}>BitFlow was designed and built by <strong className="text-bright">NAVIEL Advanced Engineering &amp; Technology</strong>.</p>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {FOUNDERS.map((f) => (
              <li key={f.name} className="rounded-xl border border-rim bg-pit/40 overflow-hidden">
                <div className="aspect-square overflow-hidden bg-shaft">
                  <Image src={f.photo} alt={`Portrait of ${f.name}, co-founder of BitFlow`} width={360} height={360} sizes="(min-width: 640px) 30vw, 90vw"
                         className={`h-full w-full object-cover ${f.crop}`} />
                </div>
                <div className="px-4 py-3 border-t border-rim">
                  <h3 className="text-[15px] font-semibold text-bright">{f.name}</h3>
                  <p className="font-term text-[10.5px] uppercase tracking-[0.18em] text-phosphor">Founder</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section n={3} id="build" title="What you can build">
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-px rounded-xl border border-rim bg-rim overflow-hidden">
            {BUILD.map((b) => (
              <li key={b.href} className="bg-void">
                <Link href={b.href} className="group block h-full px-5 py-4 hover:bg-pit/60 transition-colors">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-[15px] font-semibold text-bright group-hover:text-phosphor">{b.title}</span>
                    <span aria-hidden className="text-dim group-hover:text-phosphor">→</span>
                  </span>
                  <span className="mt-1 block text-[13.5px] leading-relaxed text-ghost">{b.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section n={4} id="toolchain" title="Toolchain">
          <div className={PROSE}>
            <p>
              Simulation in your browser runs <a className={A} href="https://github.com/steveicarus/iverilog">Icarus Verilog</a> (GPL-2.0-or-later),
              compiled to WebAssembly; the binaries and their corresponding source are listed in{" "}
              <a className={A} href="/iverilog/SOURCE.md">/iverilog/SOURCE.md</a>.
              Synthesis uses <a className={A} href="https://yosyshq.net/yosys/">Yosys</a> and nextpnr through{" "}
              <a className={A} href="https://yowasp.org/">YoWASP</a>, and board programming uses openFPGALoader.
            </p>
          </div>
        </Section>

        <section id="follow" aria-labelledby="follow-h" className="grid grid-cols-1 md:grid-cols-[180px_minmax(0,1fr)] gap-x-12 gap-y-4 border-t border-rim py-14 scroll-mt-20">
          <div>
            <p className="font-term text-[12px] tabular-nums text-phosphor">05</p>
            <h2 id="follow-h" className="font-serif text-[26px] leading-tight text-bright">Follow BitFlow</h2>
          </div>
          <div className="min-w-0 space-y-4">
            <SocialLinks variant="cards" />
            <p className="text-[13px] text-ghost">
              Looking for people to learn with? <Link href="/search" className={A}>Find people</Link> or <Link href="/socials" className={A}>see everything on /socials</Link>.
            </p>
          </div>
        </section>
      </div>

      <SiteFooter />
    </main>
  );
}
