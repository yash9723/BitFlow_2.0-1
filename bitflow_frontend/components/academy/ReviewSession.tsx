"use client";
/**
 * components/academy/ReviewSession.tsx — /review: today's flashcard queue across every Academy chapter (cards due,
 * then new ones), graded on FSRS-5 through app/api/review. Ends with a summary and when the next card is due.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CardFace, GradeBar, useSpaceFlip, type Grade, type Preview } from "@/components/academy/FlashcardDeck";

type QCard = { key: string; topic: string; title: string; front: string; back: string; isNew: boolean; preview: Preview };
type Queue = { cards: QCard[]; dueCount: number; newCount: number; seen: number; total: number; nextDue: string | null };

export default function ReviewSession() {
  const [q, setQ] = useState<Queue | null>(null);
  const [err, setErr] = useState<"signin" | "failed" | null>(null);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tally, setTally] = useState({ done: 0, again: 0, xp: 0 });

  const load = useCallback(() => {
    setErr(null);
    fetch("/api/review").then(async (r) => {
      if (r.status === 401) return setErr("signin");
      if (!r.ok) return setErr("failed");
      setQ(await r.json()); setI(0); setFlipped(false);
    }).catch(() => setErr("failed"));
  }, []);
  useEffect(load, [load]);
  useSpaceFlip(useCallback(() => setFlipped((f) => !f), []));

  const card = q?.cards[i];
  const grade = useCallback(async (g: Grade) => {
    if (!card) return;
    setBusy(true);
    try {
      const r = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: card.key, grade: g }) });
      if (!r.ok) throw new Error();
      const d = await r.json();
      setTally((t) => ({ done: t.done + 1, again: t.again + (g === 1 ? 1 : 0), xp: t.xp + (d.xp ?? 0) }));
      // "Again" goes to the back of today's queue.
      if (g === 1) setQ((cur) => cur && { ...cur, cards: [...cur.cards, { ...card, isNew: false, preview: d.preview }] });
      setI((n) => n + 1);
      setFlipped(false);
    } catch {
      setErr("failed");
    } finally {
      setBusy(false);
    }
  }, [card]);

  if (err === "signin") {
    return <p className="text-[14px] text-pale"><Link href="/login?next=/review" className="text-info hover:underline">Sign in</Link> to keep your flashcard schedule.</p>;
  }
  if (err === "failed") {
    return <p className="text-[14px] text-warn">Couldn&apos;t load or save reviews. <button onClick={load} className="underline">Try again</button></p>;
  }
  if (!q) return <p className="text-[13px] text-dim" aria-busy="true">Loading your cards…</p>;

  const left = q.cards.length - i;
  if (!card) {
    return (
      <div className="rounded-xl border border-rim bg-pit/40 p-8 text-center space-y-3">
        <p className="font-serif text-[24px] text-bright">{tally.done ? "Done for today." : "Nothing due right now."}</p>
        {tally.done > 0 && (
          <p className="text-[14px] text-pale">{tally.done} reviews · {tally.done - tally.again} remembered first time{tally.xp ? ` · +${tally.xp} XP` : ""}</p>
        )}
        <p className="text-[13px] text-ghost">
          {q.nextDue ? `Next card due ${new Date(q.nextDue).toLocaleString()}.` : "Open a chapter's flashcards to add more."}{" "}
          You&apos;ve met {q.seen} of {q.total} cards.
        </p>
        <Link href="/academy" className="inline-block text-[13px] text-info hover:underline">Back to the Academy →</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 font-term text-[11px] uppercase tracking-[0.14em] text-dim">
        <span>{card.title}{card.isNew ? " · new" : ""}</span>
        <span className="tabular-nums">{left} left · {tally.done} done</span>
      </div>
      <div className="h-1 rounded bg-rim/40 overflow-hidden" aria-hidden>
        <div className="h-full bg-phosphor transition-[width] duration-300" style={{ width: `${(i / q.cards.length) * 100}%` }} />
      </div>
      <CardFace front={card.front} back={card.back} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
      {flipped
        ? <GradeBar preview={card.preview} onGrade={grade} busy={busy} />
        : <p className="text-center text-[12px] text-dim">Think of the answer, then flip. Grade honestly: the schedule learns from it.</p>}
    </div>
  );
}
