"use client";
/**
 * components/path/PathMap.tsx — the Learning path as a signal wire. Every lesson is a node on it;
 * the wire is driven high (lit) through every lesson that's done, the current lesson is where the
 * signal has reached, and everything after it is low. Chapters ("Read") are square nodes in the
 * Academy's blue, problems ("Practice") are round, in phosphor.
 *
 * Keyboard: the nodes are one roving list. Arrow Up/Down (and Home/End) move between them, Enter
 * or Space selects one; its details open beside the map (lg and up) or under the node.
 */
import { useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { lessonLabel, practiceWindow, type Lesson, type LevelView, type ModuleView } from "@/lib/path/state";

export interface MapMotion {
  /** Lessons finished since the path was last seen: their node pulses once. */
  justDone: Set<string>;
  /** Animate the wire into the current lesson on this render (entry). */
  drawCurrentModule: boolean;
  /** The same lessons as justDone, kept after the animation (marked data-just-done). */
  finished: Set<string>;
}

interface Props {
  levels: LevelView[];
  currentKey: string | null;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  problemsLoaded: boolean;
  motion: MapMotion;
  /** The details of the selected lesson, shown inline below lg. */
  inlineDetail: ReactNode;
}

function focusSibling(e: KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(e.key)) return;
  const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-lesson]"));
  const i = nodes.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const j = e.key === "Home" ? 0 : e.key === "End" ? nodes.length - 1 : Math.max(0, Math.min(nodes.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
  nodes[j].focus();
}

export default function PathMap({ levels, currentKey, selectedKey, onSelect, problemsLoaded, motion, inlineDetail }: Props) {
  // One node is in the tab order: the selected one, else the current one, else the first.
  const tabKey = selectedKey ?? currentKey ?? levels[0]?.modules[0]?.lessons[0]?.key ?? null;
  return (
    <div onKeyDown={focusSibling} className="space-y-12">
      {levels.map((level) => (
        <section key={level.def.id} aria-labelledby={`${level.def.id}-h`}>
          <header className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-rim/60 pb-3">
            <h2 id={`${level.def.id}-h`} className="font-display text-heading-sm text-bright">{level.def.title}</h2>
            <p className="text-small text-ghost">{level.def.blurb}</p>
          </header>
          <div className="space-y-8">
            {level.modules.map((m) => (
              <ModuleSection key={m.def.id} m={m} currentKey={currentKey} selectedKey={selectedKey} tabKey={tabKey}
                onSelect={onSelect} problemsLoaded={problemsLoaded} motion={motion} inlineDetail={inlineDetail} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const STATUS_TEXT: Record<ModuleView["status"], string> = {
  "done": "Done", "in-progress": "In progress", "not-started": "Not started", "locked": "Practice locked",
};

function ModuleSection({ m, currentKey, selectedKey, tabKey, onSelect, problemsLoaded, motion, inlineDetail }: Omit<Props, "levels"> & { m: ModuleView; tabKey: string | null }) {
  const reads = m.lessons.filter((l) => l.kind === "read");
  const practice = m.lessons.filter((l) => l.kind === "practice");
  const [win0, win1] = practiceWindow(practice);
  const hasSelected = practice.some((l, i) => l.key === selectedKey && (i < win0 || i >= win1));
  const [expanded, setExpanded] = useState(false);
  const showAll = expanded || hasSelected;
  const shown = [...reads, ...(showAll ? practice : practice.slice(win0, win1))];
  const hidden = practice.length - (win1 - win0);
  const currentIndex = m.lessons.findIndex((l) => l.key === currentKey);
  const pct = m.total ? Math.round((m.done / m.total) * 100) : 0;

  return (
    <article id={`module-${m.def.id}`} aria-labelledby={`${m.def.id}-h`} className="scroll-mt-24">
      <header className="mb-3 pl-12">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 id={`${m.def.id}-h`} className="text-subhead text-bright">{m.def.title}</h3>
          <span className="font-term text-caption text-ghost tabular-nums">
            {m.total ? `${m.done} of ${m.total} done` : problemsLoaded ? "No lessons yet" : ""}
            <span className="sr-only">. {STATUS_TEXT[m.status]}.</span>
          </span>
        </div>
        <p className="mt-1 max-w-prose text-small text-pale">{m.outcome}</p>
        {m.total > 0 && (
          <div aria-hidden className="mt-2 h-[2px] w-full max-w-xs bg-rim">
            <div className="h-full bg-phosphor" style={{ width: `${pct}%` }} />
          </div>
        )}
        {m.lockReasons.length > 0 && (
          <p className="mt-2 flex items-start gap-1.5 text-small text-warn">
            <LockIcon className="mt-[3px] h-3.5 w-3.5 shrink-0" />
            <span>Practice is locked. {m.lockReasons.join(" ")}{m.lessons.some((l) => l.kind === "read") ? " The chapters are open to read now." : ""}</span>
          </p>
        )}
        {m.reread && (
          <p className="mt-1 text-small text-ghost">
            Before you start, reread <Link href={`/academy/${m.reread.slug}`} className="text-info underline-offset-2 hover:underline">{m.reread.title}</Link>.
          </p>
        )}
      </header>

      <ol className="relative">
        {shown.map((l, i) => {
          const prev = i > 0 ? shown[i - 1] : null;
          const drawable = motion.drawCurrentModule && currentIndex >= 0 && m.lessons.indexOf(l) <= currentIndex;
          return (
            <LessonRow key={l.key} l={l} m={m} first={i === 0} last={i === shown.length - 1}
              inLit={prev ? prev.status === "done" : l.status === "done" || l.status === "current"}
              selected={l.key === selectedKey} tabbable={l.key === tabKey} onSelect={onSelect}
              pulse={motion.justDone.has(l.key)} finished={motion.finished.has(l.key)} draw={drawable ? { delay: (motion.justDone.size ? 300 : 0) + Math.min(i, 10) * 35 } : null}
              inlineDetail={l.key === selectedKey ? inlineDetail : null} />
          );
        })}
        {!problemsLoaded && (
          <li className="flex min-h-[44px] items-center pl-12 text-small text-dim">Loading problems…</li>
        )}
      </ol>

      {hidden > 0 && (
        <div className="pl-12 pt-1">
          <button type="button" onClick={() => setExpanded((x) => !x)} aria-expanded={showAll}
            className="min-h-[44px] text-small text-ghost underline-offset-4 hover:text-bright hover:underline">
            {showAll ? "Show fewer problems" : `Show all ${practice.length} problems`}
          </button>
        </div>
      )}
    </article>
  );
}

interface RowProps {
  l: Lesson; m: ModuleView; first: boolean; last: boolean; inLit: boolean;
  selected: boolean; tabbable: boolean; onSelect: (k: string) => void;
  pulse: boolean; finished: boolean; draw: { delay: number } | null; inlineDetail: ReactNode;
}

function LessonRow({ l, m, first, last, inLit, selected, tabbable, onSelect, pulse, finished, draw, inlineDetail }: RowProps) {
  const outLit = l.status === "done";
  const delay = (extra: number) => ({ animationDelay: `${(draw?.delay ?? 300) + extra}ms` });
  return (
    <li className="relative">
      {/* The wire: a dim track, lit where the signal has passed. Halves meet at the node's centre (22px). */}
      {!first && <span aria-hidden className="absolute left-[19px] top-0 h-[22px] w-[2px] bg-muted" />}
      {!last && <span aria-hidden className="absolute bottom-0 left-[19px] top-[22px] w-[2px] bg-muted" />}
      {!first && inLit && <span aria-hidden className={`absolute left-[19px] top-0 h-[22px] w-[2px] bg-phosphor ${draw ? "path-wire-draw" : ""}`} style={draw ? delay(0) : undefined} />}
      {!last && outLit && <span aria-hidden className={`absolute bottom-0 left-[19px] top-[22px] w-[2px] bg-phosphor ${draw || pulse ? "path-wire-draw" : ""}`} style={draw || pulse ? delay(20) : undefined} />}

      <button
        type="button"
        data-lesson={l.key}
        tabIndex={tabbable ? 0 : -1}
        aria-label={lessonLabel(l, m)}
        aria-pressed={selected}
        aria-current={l.status === "current" ? "step" : undefined}
        data-just-done={finished || undefined}
        onClick={() => onSelect(l.key)}
        className={`group relative flex min-h-[44px] w-full items-start gap-3 rounded-md py-2.5 pl-12 pr-3 text-left transition-colors duration-150
          ${selected ? "bg-surface/70" : "hover:bg-pit"}`}
      >
        <Node l={l} pulse={pulse} />
        <span className="min-w-0 flex-1">
          <span className={`block text-body break-words ${l.status === "locked" ? "text-dim" : l.status === "current" ? "font-medium text-bright" : "text-pale group-hover:text-bright"}`}>
            {l.title}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-caption text-dim">
            <span className={l.kind === "read" ? "text-info/80" : "text-phosphor/80"}>{l.kind === "read" ? "Read" : "Practice"}</span>
            {l.kind === "read" && l.minutes ? <span>{l.minutes} min</span> : null}
            {l.kind === "practice" && l.xp ? <span className="font-term">+{l.xp} XP</span> : null}
            {l.hasFigure && <span>Interactive figure</span>}
            {l.status === "current" && <span className="text-phosphor">Up next</span>}
          </span>
        </span>
      </button>
      {inlineDetail && <div className="path-open grid lg:hidden"><div className="min-h-0 overflow-hidden">{inlineDetail}</div></div>}
    </li>
  );
}

function Node({ l, pulse }: { l: Lesson; pulse: boolean }) {
  const read = l.kind === "read";
  const shape = read ? "rounded-[4px]" : "rounded-full";
  const fill = read ? "bg-info" : "bg-phosphor";
  let cls = "", inner: ReactNode = null;
  if (l.status === "done") { cls = `${fill} border-transparent text-void`; inner = <CheckIcon className="h-3 w-3" />; }
  // The signal's edge is always phosphor; the shape still tells a chapter from a problem.
  else if (l.status === "current") { cls = "border-phosphor bg-void path-settle shadow-[0_0_0_4px_rgba(0,232,122,0.15),0_0_14px_rgba(0,232,122,0.45)]"; inner = <span className={`h-2 w-2 ${shape} bg-phosphor`} />; }
  else if (l.status === "locked") { cls = "border-dashed border-muted bg-void text-dim"; inner = <LockIcon className="h-2.5 w-2.5" />; }
  else cls = `${read ? "border-info/50" : "border-phosphor/40"} bg-void`;
  return (
    <span aria-hidden className={`absolute left-[9px] top-[11px] flex h-[22px] w-[22px] items-center justify-center border-2 ${shape} ${cls} ${pulse ? "path-pulse" : ""}`}>
      {inner}
    </span>
  );
}

export function CheckIcon({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 12 12" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5l2.2 2.2L9.5 3.5" /></svg>;
}

export function LockIcon({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 12 12" className={className} fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2.5" y="5.5" width="7" height="5" rx="1" /><path d="M4 5.5V4a2 2 0 014 0v1.5" /></svg>;
}
