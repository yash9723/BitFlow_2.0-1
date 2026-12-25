/**
 * app/heist/page.tsx — Silicon Heist: the season's hardware-security challenges and its board (lib/heist/server.ts).
 * Open to guests; solving needs an account. Names on the board follow the public-boards rule.
 */
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { getSessionUser } from "@/lib/auth-utils";
import { overview } from "@/lib/heist/server";
import { KIND_LABEL, type HeistKind } from "@/lib/heist/types";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/heist", "Silicon Heist",
  "A hardware-security CTF: find trojan triggers, patch backdoors, close timing leaks and write the properties that catch them, all graded by a formal checker.");

const KINDS: HeistKind[] = ["trigger", "patch", "consttime", "detect"];
const KIND_NOTE: Partial<Record<HeistKind, string>> = {
  trigger: "Drive the design until the hidden payload fires.",
  patch: "Remove the trojan. The checker proves nothing else changed.",
  consttime: "Make the timing independent of the secret.",
  detect: "Write the assertion that holds on the clean design and fails on this one.",
};

export default async function HeistPage() {
  const user = await getSessionUser();
  const { season, challenges, board } = await overview(user?.id ?? null);
  const mine = challenges.filter((c) => c.you?.solved);
  const myPoints = mine.reduce((s, c) => s + (c.you?.points ?? 0), 0);
  const ends = new Date(season.endsAt);

  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-5xl mx-auto px-6 pt-14 pb-20">
        <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Silicon Heist · hardware-security CTF</p>
        <h1 className="mt-2 font-serif text-[36px] leading-tight">{season.title}</h1>
        <p className="mt-3 text-[14px] text-pale max-w-[66ch]">
          Every design here hides something: a backdoor, a timing leak, a way into supervisor mode. Your answers are graded
          by a formal checker (Yosys and Z3), not by a stored flag, so any correct answer counts. Hints cost points.
          The season ends {ends.toUTCString().slice(5, 16)}; writeups open when you solve a challenge, or for everyone then.
        </p>
        <p className="mt-3 text-[14px] text-pale">These are made up. For two that really happened, see <Link href="/famous-bugs" className="text-info hover:underline">Bugs that made history</Link>.</p>
        {user ? (
          <p className="mt-4 font-term text-[12px] text-ghost">
            You: <span className="text-phosphor">{myPoints}</span> points · {mine.length} of {challenges.length} solved
          </p>
        ) : (
          <p className="mt-4 text-[13px] text-ghost">
            <Link href="/login?next=/heist" className="text-info hover:underline">Sign in</Link> to submit answers and join the board.
          </p>
        )}

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_280px]">
          <div className="space-y-9">
            {KINDS.map((kind) => {
              const list = challenges.filter((c) => c.kind === kind);
              if (!list.length) return null;
              return (
                <section key={kind} aria-labelledby={`k-${kind}`}>
                  <h2 id={`k-${kind}`} className="font-term text-[12px] uppercase tracking-[0.16em] text-pale">{KIND_LABEL[kind]}</h2>
                  <p className="mt-1 text-[13px] text-ghost">{KIND_NOTE[kind]}</p>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {list.map((c) => (
                      <li key={c.id}>
                        <Link href={`/heist/${c.id}`}
                              className={`block h-full rounded-xl border p-4 transition-colors hover:border-phosphor/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-phosphor ${c.you?.solved ? "border-phosphor/40 bg-phosphor/[0.04]" : "border-rim"}`}>
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="text-[14px] text-bright">{c.title}</span>
                            <span className="font-term text-[12px] text-phosphor shrink-0">{c.points}</span>
                          </span>
                          <span className="mt-2 flex flex-wrap gap-x-3 font-term text-[11px] text-dim">
                            <span>{c.difficulty}</span>
                            <span>{c.solves === 0 ? "unsolved" : `${c.solves} solve${c.solves === 1 ? "" : "s"}`}</span>
                            {c.you?.solved && <span className="text-phosphor">solved · {c.you.points} pts</span>}
                            {!c.you?.solved && (c.you?.hintsUsed ?? 0) > 0 && <span>{c.you!.hintsUsed} hint{c.you!.hintsUsed === 1 ? "" : "s"} taken</span>}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <aside aria-labelledby="board">
            <h2 id="board" className="font-term text-[12px] uppercase tracking-[0.16em] text-pale">Board</h2>
            {board.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-rim p-4 text-[13px] text-ghost">No solves yet. First blood is open.</p>
            ) : (
              <ol className="mt-3 divide-y divide-rim/60 rounded-xl border border-rim">
                {board.map((r) => (
                  <li key={r.rank} className={`flex items-center gap-3 px-3 py-2 text-[13px] ${r.you ? "bg-phosphor/[0.06]" : ""}`}>
                    <span className="w-6 font-term text-[11px] text-dim">{r.rank}</span>
                    <span className="min-w-0 flex-1 truncate">{r.name}{r.you && <span className="text-dim"> (you)</span>}</span>
                    {r.firstBloods > 0 && <span className="font-term text-[10px] text-warn" title="First to solve">{r.firstBloods}× first</span>}
                    <span className="font-term text-[12px] text-phosphor">{r.points}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 text-[12px] text-dim">Points, then who got there first. Under-18s appear as a student tag.</p>
          </aside>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
