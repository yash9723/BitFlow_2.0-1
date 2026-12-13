"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import ScrollUnlock from "@/components/ScrollUnlock";
import ArticleSections from "@/components/academy/ArticleSections";
import QuizPanel from "@/components/academy/QuizPanel";
import FlashcardDeck from "@/components/academy/FlashcardDeck";
import VideoList from "@/components/academy/VideoList";
import InteractiveWidget from "@/components/academy/InteractiveWidget";
import type { AcademyTopic } from "@/lib/academy-types";
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_STYLES,
} from "@/lib/academy-meta";
import {
  markTopicVisited,
  markTopicCompleted,
  loadAcademyProgress,
  quizPassed,
} from "@/lib/academy-progress-storage";
import SiteHeader from "@/components/SiteHeader";
import HelpfulBlock from "@/components/feedback/HelpfulBlock";
import { useAuth } from "@/hooks/useAuth";
import { LESSONS_SYNCED, reportLesson } from "@/lib/lesson-sync";
import { chapterKey, pathHref } from "@/lib/path/state";

type Tab = "learn" | "quiz" | "flashcards" | "videos";

interface Props {
  topic: AcademyTopic;
  prev?: AcademyTopic;
  next?: AcademyTopic;
}

export default function TopicView({ topic, prev, next }: Props) {
  const [tab, setTab] = useState<Tab>("learn");
  const [completed, setCompleted] = useState(false);
  // Reading is open to everyone; the quiz, flashcards and saved progress need an account.
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!user) return;
    markTopicVisited(topic.slug);
    const p = loadAcademyProgress();
    setCompleted(p.completedTopics.includes(topic.slug));
    // Finished on another device: the account's progress arrives a moment later.
    const refresh = () => setCompleted(loadAcademyProgress().completedTopics.includes(topic.slug));
    window.addEventListener(LESSONS_SYNCED, refresh);
    return () => window.removeEventListener(LESSONS_SYNCED, refresh);
  }, [topic.slug, user]);

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "learn",       label: "Article" },
    { id: "quiz",        label: "Quiz",        count: topic.quiz.length },
    { id: "flashcards",  label: "Flashcards",  count: topic.flashcards.length },
    ...(topic.videos.length ? [{ id: "videos" as Tab, label: "Videos", count: topic.videos.length }] : []),
  ];

  // The active-tab underline slides to the new tab as a phosphor trace (transform only; tabs are
  // switched often, so it stays subtle). Measured from the buttons, so labels can be any width.
  const tabEls = useRef(new Map<string, HTMLButtonElement>());
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = tabEls.current.get(tab);
    if (el) setBar({ x: el.offsetLeft, w: el.offsetWidth });
  }, [tab]);

  return (
    <div className="min-h-screen bg-void text-bright">
      <ScrollUnlock />

      <SiteHeader />
      <header className="sticky top-14 z-20 h-12 flex items-center justify-between px-6 bg-surface/90 border-b border-rim backdrop-blur-sm">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/academy" className="font-mono text-[10px] text-dim hover:text-ghost shrink-0">
            ← Academy
          </Link>
          <span className="text-rim shrink-0">·</span>
          <span className="font-mono text-[11px] text-ghost truncate">{topic.title}</span>
          {completed && (
            <span className="shrink-0 font-mono text-[8px] text-phosphor border border-phosphor/30 px-1.5 py-0.5 rounded">
              ✓ done
            </span>
          )}
        </div>
        {user && (
          <Link href={pathHref(chapterKey(topic.slug))} className="shrink-0 text-[12px] text-ghost hover:text-bright">
            Your learning path
          </Link>
        )}
      </header>

      <div className="px-6 py-8 border-b border-rim/30 bg-gradient-to-b from-surface/15 to-transparent">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-2xl">{topic.icon}</span>
            <span
              className={`font-mono text-[8px] px-2 py-0.5 rounded border uppercase tracking-wider ${
                DIFFICULTY_STYLES[topic.difficulty] ?? ""
              }`}
            >
              {DIFFICULTY_LABELS[topic.difficulty]}
            </span>
            <span className="font-mono text-[8px] text-dim">
              ~{topic.estimatedMinutes} min
            </span>
          </div>
          <h1 className="font-display text-[24px] font-bold text-bright mb-2">
            {topic.title}
          </h1>
          <p className="font-display font-normal text-[15px] text-ghost leading-relaxed">
            {topic.summary}
          </p>
        </div>
      </div>

      <div className="sticky top-12 z-[9] bg-void/95 border-b border-rim/40 backdrop-blur-sm">
        <div className="relative max-w-3xl mx-auto px-6 flex gap-1 overflow-x-auto">
          {bar && (
            <span aria-hidden className="absolute bottom-0 left-0 h-[2px] w-px origin-left bg-info shadow-[0_0_6px_rgba(77,184,255,.7)] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
                  style={{ transform: `translateX(${bar.x}px) scaleX(${bar.w})` }} />
          )}
          {tabs.map((t) => (
            <button
              key={t.id}
              ref={(el) => { if (el) tabEls.current.set(t.id, el); }}
              type="button"
              onClick={() => setTab(t.id)}
              className={`font-display font-medium text-[13px] px-4 py-3 border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? `${bar ? "border-transparent" : "border-info"} text-info`
                  : "border-transparent text-dim hover:text-ghost"
              }`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1.5 text-[11px] opacity-60">({t.count})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-6 py-8 font-display font-normal">
        {tab === "learn" && (
          <div className="space-y-8">
            {topic.interactive && (
              <InteractiveWidget id={topic.interactive} />
            )}
            <ArticleSections sections={topic.sections} />
            {topic.extraInteractives?.map((id) => (
              <InteractiveWidget key={id} id={id} />
            ))}
            <HelpfulBlock target={topic.slug} what="chapter" />
          </div>
        )}
        {(tab === "quiz" || tab === "flashcards") && !user && (
          loading ? null : (
            <div className="rounded-xl border border-rim/60 bg-surface/40 p-8 text-center space-y-4">
              <p className="text-[14px] text-bright">Sign in to take the {tab === "quiz" ? "quiz" : "flashcards"}.</p>
              <p className="text-[12px] text-ghost">The article is open to everyone. A free account lets you take quizzes and flashcards and saves your progress.</p>
              <Link
                href={`/login?mode=register&next=${encodeURIComponent(`/academy/${topic.slug}`)}`}
                className="inline-block px-6 py-3 rounded-lg bg-phosphor text-void text-[13px] font-bold hover:bg-phosphor-glow transition-colors"
              >
                Sign in or create a free account →
              </Link>
            </div>
          )
        )}
        {tab === "quiz" && !!user && (
          <QuizPanel
            questions={topic.quiz}
            onComplete={(score, total) => {
              if (quizPassed(score, total)) {
                markTopicCompleted(topic.slug, score);
                setCompleted(true);
                void reportLesson({ kind: "academy", slug: topic.slug, done: true, quizScore: score });
              }
            }}
          />
        )}
        {tab === "quiz" && !!user && completed && (
          <div className="mt-6 flex flex-col gap-3 rounded-xl border border-phosphor/30 bg-phosphor/5 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[14px] text-bright">Chapter done. It&apos;s ticked off on your learning path.</p>
            <Link href={pathHref(chapterKey(topic.slug))} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-phosphor px-5 text-[14px] font-semibold text-void hover:bg-phosphor-glow">
              Back to your path
            </Link>
          </div>
        )}
        {tab === "flashcards" && !!user && <FlashcardDeck cards={topic.flashcards} topic={topic.slug} />}
        {tab === "videos" && <VideoList videos={topic.videos} />}
      </main>

      <nav className="max-w-3xl mx-auto px-6 py-6 flex justify-between border-t border-rim/30">
        {prev ? (
          <Link
            href={`/academy/${prev.slug}`}
            className="font-mono text-[10px] text-dim hover:text-info transition-colors"
          >
            ← {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={`/academy/${next.slug}`}
            className="font-mono text-[10px] text-dim hover:text-info transition-colors"
          >
            {next.title} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
