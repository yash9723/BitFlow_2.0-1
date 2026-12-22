"use client";
/**
 * components/path/Panels.tsx — the two panels around the Learning path's map:
 *   ContinueBar   first thing on the page: the next lesson with "Continue learning", how far along
 *                 the learner is, and the whole path in one row (one tick per module).
 *   LessonDetail  the selected lesson: what it is, its state or why it's locked, and the link to open it.
 */
import Link from "next/link";
import type { Lesson, LevelView, ModuleView, PathView } from "@/lib/path/state";
import { CheckIcon, LockIcon } from "./PathMap";

const primary = "inline-flex min-h-[44px] items-center justify-center rounded-md bg-phosphor px-5 text-body font-semibold text-void transition-colors duration-150 hover:bg-phosphor-dim focus-visible:outline-offset-2";
const secondary = "inline-flex min-h-[44px] items-center justify-center rounded-md border border-rim px-4 text-body text-pale transition-colors duration-150 hover:border-muted hover:text-bright";

function moduleOf(levels: LevelView[], l: Lesson): ModuleView | undefined {
  return levels.flatMap((x) => x.modules).find((m) => m.def.id === l.moduleId);
}

export function ContinueBar({ view, loading, onJump }: { view: PathView; loading: boolean; onJump: (moduleId: string) => void }) {
  const cur = view.current;
  const m = cur ? moduleOf(view.levels, cur) : undefined;
  return (
    <section aria-labelledby="continue-h" className="rounded-xl border border-rim bg-pit/70 p-5 md:p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h2 id="continue-h" className="text-small text-ghost">
            {view.complete ? "You've finished the path" : cur ? "Up next" : loading ? "Finding your place…" : "Your next lesson"}
          </h2>
          {cur && m ? (
            <>
              <p className="mt-1 text-heading-sm text-bright break-words">{cur.title}</p>
              <p className="mt-1 text-small text-pale">
                {cur.kind === "read" ? "Read" : "Practice"} in {m.def.title}, lesson {cur.index} of {m.total}
                {cur.kind === "read" && cur.minutes ? `, about ${cur.minutes} minutes` : ""}
              </p>
            </>
          ) : view.complete ? (
            <p className="mt-1 text-body text-pale">Every chapter read and every problem solved. Review any lesson below, or take on the Arena.</p>
          ) : !loading && view.progressKnown ? (
            <p className="mt-1 text-body text-pale">Nothing is open right now. Earn XP in the Arena to unlock the next module.</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {cur ? (
            <Link href={cur.href} className={primary}>Continue learning</Link>
          ) : view.complete || (!loading && view.progressKnown) ? (
            <Link href="/arena" className={primary}>Go to the Arena</Link>
          ) : null}
        </div>
      </div>

      {view.total > 0 && view.progressKnown && (
        <div className="mt-6">
          <p className="mb-2 font-term text-caption text-ghost tabular-nums">{view.done} of {view.total} lessons done</p>
          <nav aria-label="Modules" className="flex flex-wrap gap-x-4 gap-y-3">
            {view.levels.map((level) => (
              <div key={level.def.id} className="min-w-0">
                <p className="mb-1 text-caption text-dim">{level.def.title}</p>
                <ol className="flex gap-1">
                  {level.modules.map((mod) => {
                    const here = cur?.moduleId === mod.def.id;
                    const pct = mod.total ? (mod.done / mod.total) * 100 : 0;
                    return (
                      <li key={mod.def.id}>
                        <button type="button" onClick={() => onJump(mod.def.id)}
                          aria-label={`${mod.def.title}: ${mod.done} of ${mod.total} done${mod.status === "locked" ? ", practice locked" : ""}${here ? ", you are here" : ""}`}
                          title={mod.def.title}
                          className="group flex h-6 items-center">
                          <span className={`relative block h-2 w-5 overflow-hidden rounded-[1px] sm:w-7 ${mod.status === "locked" ? "border border-dashed border-muted" : "bg-muted"} ${here ? "outline outline-2 outline-offset-2 outline-phosphor" : ""} group-hover:bg-rim`}>
                            <span className="absolute inset-y-0 left-0 bg-phosphor" style={{ width: `${pct}%` }} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </nav>
        </div>
      )}
    </section>
  );
}

export function LessonDetail({ lesson, view, idPrefix }: { lesson: Lesson | null; view: PathView; idPrefix: string }) {
  if (!lesson) {
    return <p className="p-5 text-small text-ghost">Pick a lesson on the path to see what it covers.</p>;
  }
  const m = moduleOf(view.levels, lesson);
  const read = lesson.kind === "read";
  const action = lesson.status === "done" ? (read ? "Read again" : "Solve again")
    : lesson.status === "current" ? "Continue learning"
    : read ? "Start reading" : "Start problem";
  const unreadChapter = m?.lessons.find((l) => l.kind === "read" && l.status !== "done");
  return (
    <div key={lesson.key} className="path-detail-in space-y-4 p-5" aria-labelledby={`${idPrefix}-h`}>
      <div>
        <p className="flex flex-wrap gap-x-3 text-caption text-dim">
          <span className={read ? "text-info" : "text-phosphor"}>{read ? "Read a chapter" : "Practice problem"}</span>
          {m && <span>Lesson {lesson.index} of {m.total} in {m.def.title}</span>}
        </p>
        <h2 id={`${idPrefix}-h`} className="mt-1 text-subhead text-bright break-words">{lesson.title}</h2>
      </div>

      {read && lesson.summary && <p className="text-small text-pale">{lesson.summary}</p>}

      <ul className="space-y-1 text-small text-pale">
        {read && lesson.minutes ? <li>About {lesson.minutes} minutes, then a short quiz. Score 8 in 10 or better to finish it.</li> : null}
        {m?.def.id === "mod_riscv" && <li>Each part you build runs <Link href="/core" className="text-info hover:underline">Snake and three other programs</Link>.</li>}
        {!read && <li>Write it in Verilog. It&apos;s done when your design passes the hidden tests.{lesson.xp ? <span className="font-term text-ghost"> +{lesson.xp} XP</span> : null}</li>}
        {lesson.hasFigure && <li>Includes an interactive figure you can drive yourself.</li>}
      </ul>

      <StatusLine lesson={lesson} m={m} known={view.progressKnown} />

      {lesson.status === "locked" ? (
        unreadChapter ? <Link href={unreadChapter.href} className={secondary}>Read {unreadChapter.title} first</Link>
          : view.current ? <Link href={view.current.href} className={secondary}>Go to your next lesson</Link> : null
      ) : (
        <Link href={lesson.href} className={lesson.status === "done" ? secondary : primary}>{action}</Link>
      )}

      {m && <p className="border-t border-rim/60 pt-3 text-small text-ghost">After {m.def.title}: {m.outcome}</p>}
    </div>
  );
}

function StatusLine({ lesson, m, known }: { lesson: Lesson; m?: ModuleView; known: boolean }) {
  if (!known) return <p className="text-small text-ghost">Your progress didn&apos;t load, so this lesson&apos;s state isn&apos;t shown.</p>;
  if (lesson.status === "done")
    return <p className="flex items-center gap-1.5 text-small text-phosphor"><CheckIcon className="h-3.5 w-3.5" />{lesson.kind === "read" ? `Done${lesson.quizScore != null ? `, quiz score ${lesson.quizScore}` : ""}` : "Solved"}</p>;
  if (lesson.status === "locked")
    return <p className="flex items-start gap-1.5 text-small text-warn"><LockIcon className="mt-[3px] h-3.5 w-3.5 shrink-0" /><span>Locked. {m?.lockReasons.join(" ")}</span></p>;
  if (lesson.status === "current") return <p className="text-small text-phosphor">This is your next lesson.</p>;
  return <p className="text-small text-ghost">Not started.</p>;
}
