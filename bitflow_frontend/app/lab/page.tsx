/**
 * app/lab/page.tsx — the Board Lab: hands-on lessons on a 3D FPGA board (lib/lab/lessons.ts).
 */
import Link from "next/link";
import type { Metadata } from "next";
import { LESSONS, STAGES, lessonIndex } from "@/lib/lab/lessons";
import { SITE_URL, jsonLd, pageMeta } from "@/lib/site";
import { VIEWS } from "@/lib/lab/boards3d";
import { LabCount, LabDone, StageCount } from "@/components/lab/LabProgress";

const TITLE = "Board Lab: learn FPGAs on a 3D board";
const DESCRIPTION =
  `${LESSONS.length} free hands-on lessons: write Verilog, watch it run on a 3D FPGA board in your browser, get it checked, then put it on a real Tang Nano, ULX3S or OrangeCrab.`;
export const metadata: Metadata = pageMeta("/lab", TITLE, DESCRIPTION);

const PARTS: [RegExp, string][] = [[/^led$/, "LEDs"], [/^btn$/, "buttons"], [/^sw$/, "switches"], [/^(hex|seg)/, "display"], [/^rgb$/, "RGB LED"], [/^(tx|rx)$/, "serial"], [/^buzz$/, "buzzer"], [/^servo$/, "servo"], [/^sr_clk$/, "shift register"], [/^row$/, "keypad"], [/^vga_hs$/, "screen"], [/^audio$/, "speaker"], [/^motor_l$/, "robot"], [/^clk$/, "clock"]];
const parts = (ports: string[]) => PARTS.filter(([re]) => ports.some((p) => re.test(p))).map(([, label]) => label);

const stages = STAGES.map((s, k) => { const first = k ? lessonIndex(STAGES[k - 1].last) + 1 : 0; return { ...s, first, lessons: LESSONS.slice(first, lessonIndex(s.last) + 1) }; });

export default function LabIndex() {
  const schema = {
    "@context": "https://schema.org", "@type": "Course", name: "BitFlow Board Lab", description: DESCRIPTION,
    url: `${SITE_URL}/lab`, isAccessibleForFree: true, educationalLevel: "Beginner", inLanguage: "en",
    provider: { "@type": "Organization", name: "BitFlow", url: SITE_URL },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: "online" },
    hasPart: LESSONS.map((l, i) => ({ "@type": "LearningResource", position: i + 1, name: l.title, description: l.summary, url: `${SITE_URL}/lab/${l.slug}` })),
  };
  return (
    <div className="space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <span className="inline-block font-mono text-[10px] text-phosphor uppercase tracking-widest border border-phosphor/25 bg-phosphor/10 px-3 py-1 rounded-full">Board Lab</span>
          <h1 className="font-serif text-[30px] sm:text-[34px] text-bright leading-tight">Build real hardware, one LED at a time.</h1>
          <p className="text-[14px] text-ghost leading-relaxed">
            Write Verilog and watch it run on a 3D FPGA board, right here in your browser: LEDs, buttons and a display first, then a screen, a speaker and a robot.
            Each lesson checks your design, and when it works you can put it on a real board with one click.
          </p>
        </div>
        <LabCount total={LESSONS.length} />
      </section>

      <Link href="/lab/bench" className="group relative block overflow-hidden rounded-xl border border-rim bg-pit hover:border-phosphor/50 transition-colors">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/lab/bench.webp" width={1600} height={700} alt="The Bench: a circuit board wired to a monitor showing coloured rings, a knob and a speaker" className="w-full h-56 sm:h-72 object-cover object-[60%_45%] transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.02]" />
        <div className="absolute inset-0 bg-gradient-to-t from-void via-void/60 to-transparent sm:bg-gradient-to-r sm:via-void/50" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 sm:inset-y-0 sm:right-auto sm:w-[26rem] p-4 sm:p-6 flex flex-col justify-end sm:justify-center gap-2">
          <h2 className="text-[20px] sm:text-[24px] font-semibold text-bright">The Bench</h2>
          <p className="text-[12.5px] text-pale leading-relaxed">Put a screen, a speaker or a robot on the table and wire it to your own Verilog. Clip on a logic analyser when something looks odd.</p>
          <span className="font-mono text-[12px] text-phosphor">Open the bench →</span>
        </div>
      </Link>

      <div className="space-y-8">
        {stages.map((s, k) => (
          <section key={s.title} aria-labelledby={`stage-${k + 1}`} className="grid gap-3 lg:gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <div className="space-y-1 lg:pt-1">
              <h2 id={`stage-${k + 1}`} className="text-[16px] font-semibold text-bright">{s.title}</h2>
              <p className="text-[12px] text-ghost leading-relaxed">{s.about}</p>
              <StageCount slugs={s.lessons.map((l) => l.slug)} />
            </div>
            <ol start={s.first + 1} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {s.lessons.map((l, i) => (
                <li key={l.slug}>
                  <Link href={`/lab/${l.slug}`} className="group flex flex-col h-full gap-2 rounded-lg border border-rim bg-pit/40 p-4 hover:border-phosphor/40 hover:bg-pit/70 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-dim">Lesson {s.first + i + 1}</span>
                      <LabDone slug={l.slug} />
                    </div>
                    <h3 className="text-[15px] font-semibold text-bright group-hover:text-phosphor transition-colors">{l.title}</h3>
                    <p className="text-[12px] text-ghost leading-relaxed flex-1">{l.summary}</p>
                    <p className="font-mono text-[10px] text-dim">{parts(Object.keys(l.ports)).join(" · ")}</p>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <section aria-labelledby="boards" className="space-y-3">
        <div className="space-y-1 max-w-2xl">
          <h2 id="boards" className="text-[16px] font-semibold text-bright">{VIEWS.length} boards to run it on</h2>
          <p className="text-[12px] text-ghost leading-relaxed">
            Pick one, turn it round and look closely: your design drives its LEDs and answers its buttons. BitFlow drew some of them after their makers&apos; pictures, and {VIEWS.filter((v) => v.model).length} come straight from the makers&apos; own design files. <Link href="/lab/credits" className="text-info hover:underline">Who made them</Link>
          </p>
        </div>
        <ul className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {VIEWS.map((v) => (
            <li key={v.id}>
              <Link href={`/lab/${LESSONS[0].slug}?board=${v.id}`} className="group block h-full overflow-hidden rounded-lg border border-rim bg-pit/40 hover:border-phosphor/50 transition-colors">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/lab/boards/${v.id}.webp`} width={360} height={225} alt="" loading="lazy" decoding="async" className="block w-full aspect-[8/5] object-cover bg-void" />
                <div className="p-2.5 space-y-0.5"><h3 className="text-[13px] font-semibold text-bright group-hover:text-phosphor transition-colors">{v.name}</h3><p className="text-[11px] text-ghost leading-snug">{v.about}</p></div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-rim bg-pit/30 p-4 sm:p-5 grid gap-4 sm:grid-cols-3 text-[12px] text-ghost leading-relaxed">
        <div><h2 className="font-mono text-[10px] text-dim uppercase tracking-widest mb-1">Runs for real</h2>Your Verilog is synthesized to gates in your browser and simulated cycle by cycle. Nothing is faked or pre-recorded.</div>
        <div><h2 className="font-mono text-[10px] text-dim uppercase tracking-widest mb-1">Checked for you</h2>Each lesson drives your design like a test bench would and tells you which goal failed and why.</div>
        <div><h2 className="font-mono text-[10px] text-dim uppercase tracking-widest mb-1">Then on a real board</h2>Build for a Tang Nano 9K, iCEstick or iCEBreaker and program it from the <Link href="/flash" className="text-info hover:underline">flasher</Link>. No toolchain to install.</div>
      </section>
    </div>
  );
}
