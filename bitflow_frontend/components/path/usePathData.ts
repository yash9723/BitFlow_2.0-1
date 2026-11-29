"use client";
/**
 * components/path/usePathData.ts — loads what the Learning path needs and works out its state
 * (lib/path/state.ts): the problem list, problem progress, and the chapters the account has passed.
 * Chapters passed in this browser but not yet synced (lib/lesson-sync.ts) count too.
 *
 * Also remembers, per account, which lessons were done when the path was last seen, so a lesson
 * finished since then can be marked with a short animation (`justDone`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ACADEMY_TOPIC_META } from "@/lib/academy-meta";
import { loadAcademyProgress } from "@/lib/academy-progress-storage";
import { LESSONS_SYNCED } from "@/lib/lesson-sync";
import { buildPath, newlyDone, type ChaptersDone, type PathProblem, type PathProgress, type PathView } from "@/lib/path/state";

interface Loaded { problems: PathProblem[] | null; progress: PathProgress | null; serverChapters: ChaptersDone; error: boolean }

const SEEN = (userId: string) => `bitflow_path_seen_v1:${userId}`;

async function json(url: string) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

export function usePathData(userId: string | undefined) {
  const [data, setData] = useState<Loaded | null>(null);
  const [localDone, setLocalDone] = useState<string[]>([]);
  const [justDone, setJustDone] = useState<string[]>([]);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    setRetrying(true);
    const [problems, progress, lessons] = await Promise.allSettled([json("/api/problems"), json("/api/progress"), json("/api/progress/lessons")]);
    const serverChapters: ChaptersDone = {};
    if (lessons.status === "fulfilled")
      for (const r of (lessons.value.lessons ?? []) as { kind: string; slug: string; done: boolean; quizScore: number | null; completedAt: string | null }[])
        if (r.kind === "academy" && r.done) serverChapters[r.slug] = { quizScore: r.quizScore, completedAt: r.completedAt ? Date.parse(r.completedAt) : null };
    const p = progress.status === "fulfilled" ? progress.value.progress : null;
    setData({
      problems: problems.status === "fulfilled" ? (problems.value.problems ?? []) : null,
      progress: p && lessons.status === "fulfilled" ? p : null,   // without both, done and locked can't be told
      serverChapters,
      error: [problems, progress, lessons].some((r) => r.status === "rejected"),
    });
    setRetrying(false);
  }, []);

  useEffect(() => {
    void load();
    const reread = () => setLocalDone(loadAcademyProgress().completedTopics);
    reread();
    window.addEventListener(LESSONS_SYNCED, reread);
    return () => window.removeEventListener(LESSONS_SYNCED, reread);
  }, [load]);

  const view: PathView = useMemo(() => {
    const chaptersDone: ChaptersDone = { ...data?.serverChapters };
    if (data?.progress) for (const slug of localDone) chaptersDone[slug] ??= { quizScore: null, completedAt: null };
    return buildPath({ problems: data?.problems ?? [], progress: data?.progress ?? null, chaptersDone, chapters: ACADEMY_TOPIC_META });
  }, [data, localDone]);

  // What was finished since the path was last seen: worked out once per visit, on the first load
  // with known progress (a second load, a retry or React's dev double-mount must not re-diff
  // against the list this one just saved).
  const diffed = useRef(false);
  useEffect(() => {
    if (!userId || !data?.problems || !view.progressKnown || diffed.current) return;
    diffed.current = true;
    const done = view.lessons.filter((l) => l.status === "done").map((l) => l.key);
    let seen: unknown = null;
    try { seen = JSON.parse(localStorage.getItem(SEEN(userId)) ?? "null"); } catch { /* blocked storage: no animation */ }
    setJustDone(newlyDone(Array.isArray(seen) ? seen : null, done));
    try { localStorage.setItem(SEEN(userId), JSON.stringify(done)); } catch { /* ignore */ }
  }, [userId, data, view]);

  return { view, loading: !data, problemsLoaded: !!data?.problems, error: !!data?.error, retrying, retry: load, justDone, xp: data?.progress?.totalXp ?? null };
}
