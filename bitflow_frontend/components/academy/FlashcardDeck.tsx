"use client";
/**
 * components/academy/FlashcardDeck.tsx — a chapter's flashcards. Flip a card, then grade how well you knew it
 * (Again / Hard / Good / Easy); the grade schedules it on FSRS-5 (app/api/review) and moves on. /review gathers the
 * cards due across every chapter. Also exports GradeBar and CardFace, shared with app/review.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { AcademyFlashcard } from "@/lib/academy-types";

export type Grade = 1 | 2 | 3 | 4;
export type Preview = Record<Grade, string>;
type Schedule = { due: string; reps: number; lapses: number } | null;
/** Same key as lib/flashcards.ts cardKey (kept inline so the Academy content stays out of this bundle). */
const cardKey = (topic: string, id: string) => `${topic}/${id}`;

const GRADES: { g: Grade; label: string; key: string; tone: string }[] = [
  { g: 1, label: "Again", key: "1", tone: "border-danger/50 text-danger hover:bg-danger/10" },
  { g: 2, label: "Hard",  key: "2", tone: "border-warn/50 text-warn hover:bg-warn/10" },
  { g: 3, label: "Good",  key: "3", tone: "border-phosphor/50 text-phosphor hover:bg-phosphor/10" },
  { g: 4, label: "Easy",  key: "4", tone: "border-info/50 text-info hover:bg-info/10" },
];

/** The four grade buttons with when each would bring the card back; keys 1-4 work too. */
export function GradeBar({ preview, onGrade, busy }: { preview?: Preview; onGrade: (g: Grade) => void; busy?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const g = GRADES.find((x) => x.key === e.key);
      if (g) { e.preventDefault(); onGrade(g.g); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onGrade]);
  return (
    <div role="group" aria-label="How well did you know it?" className="grid grid-cols-4 gap-2">
      {GRADES.map(({ g, label, key, tone }) => (
        <button key={g} type="button" disabled={busy} onClick={() => onGrade(g)}
                className={`rounded-lg border px-2 py-2 text-center transition-colors disabled:opacity-50 ${tone}`}>
          <span className="block text-[13px] font-semibold">{label}</span>
          <span className="block font-term text-[10.5px] text-dim">{preview?.[g] ?? "…"} · {key}</span>
        </button>
      ))}
    </div>
  );
}

/** One card face: question, or the answer once flipped. */
export function CardFace({ front, back, flipped, onFlip, label }: { front: string; back: string; flipped: boolean; onFlip: () => void; label?: string }) {
  return (
    <button type="button" onClick={onFlip} aria-pressed={flipped}
            className="w-full min-h-[170px] rounded-xl border border-rim bg-pit/50 p-6 flex items-center justify-center text-center transition-colors hover:border-info/40">
      <span>
        <span className="block font-term text-[10.5px] uppercase tracking-[0.16em] text-dim mb-3">
          {label ? `${label} · ` : ""}{flipped ? "Answer" : "Question · tap or Space to flip"}
        </span>
        <span className="block text-[16px] text-bright leading-relaxed">{flipped ? back : front}</span>
      </span>
    </button>
  );
}

/** Space flips the card unless a button has focus (Space already presses it). */
export function useSpaceFlip(flip: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        flip();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flip]);
}

export default function FlashcardDeck({ cards, topic }: { cards: AcademyFlashcard[]; topic: string }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sched, setSched] = useState<Record<string, { schedule: Schedule; preview: Preview }>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    fetch(`/api/review?topic=${encodeURIComponent(topic)}`).then((r) => r.ok ? r.json() : null).then((d) => {
      if (d?.cards) setSched(Object.fromEntries(d.cards.map((c: { key: string; schedule: Schedule; preview: Preview }) => [c.key, c])));
    }).catch(() => {});
  }, [topic]);
  useSpaceFlip(() => setFlipped((f) => !f));

  if (cards.length === 0) return null;
  const card = cards[index];
  const key = cardKey(topic, card.id);
  const s = sched[key];
  const go = (d: number) => { setFlipped(false); setNote(""); setIndex((i) => (i + d + cards.length) % cards.length); };

  const grade = async (g: Grade) => {
    setBusy(true);
    try {
      const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, grade: g }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) { setNote(d?.error ?? "Couldn't save that review."); setBusy(false); return; }
      setSched((m) => ({ ...m, [key]: { schedule: d.schedule, preview: d.preview } }));
      setNote(`Saved: back ${g === 1 ? "in 10 minutes" : `on ${new Date(d.schedule.due).toLocaleDateString()}`}${d.xp ? ` · +${d.xp} XP` : ""}.`);
      // Stay busy until the next card is up, so a second key press can't grade this one again.
      setTimeout(() => { go(1); setBusy(false); }, 450);
      return;
    } catch {
      setNote("You're offline; that review wasn't saved.");
    }
    setBusy(false);
  };

  const status = !s ? "" : !s.schedule ? "new" : new Date(s.schedule.due) <= new Date() ? "due now" : `due ${new Date(s.schedule.due).toLocaleDateString()}`;

  return (
    <div className="space-y-4">
      <CardFace front={card.front} back={card.back} flipped={flipped} onFlip={() => setFlipped(!flipped)} label={status} />
      {flipped && <GradeBar preview={s?.preview} onGrade={grade} busy={busy} />}
      <p aria-live="polite" className="min-h-[1.2em] text-[12px] text-ghost">{note}</p>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => go(-1)} className="text-[13px] px-4 py-1.5 rounded border border-rim/50 text-ghost hover:border-rim">← Prev</button>
        <span className="text-[12px] text-dim tabular-nums">{index + 1} / {cards.length}</span>
        <button type="button" onClick={() => go(1)} className="text-[13px] px-4 py-1.5 rounded border border-rim/50 text-ghost hover:border-rim">Next →</button>
      </div>
      <p className="text-[12px] text-dim">
        Grades schedule each card with spaced repetition. <Link href="/review" className="text-info hover:underline">Review everything due →</Link>
      </p>
    </div>
  );
}
