"use client";
/**
 * /learn — the Learning path: every Academy chapter ("Read") and every graded problem ("Practice"),
 * in one order, module by module (lib/path). Opens on "Continue learning"; the map below shows where
 * the learner is, and selecting a lesson shows its details beside the map (or under it on phones).
 *
 * `?lesson=<key>` selects a lesson and scrolls to it: the lesson pages link back here that way.
 * Sign-in is required (app/learn/layout.tsx).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ScrollUnlock from "@/components/ScrollUnlock";
import SiteHeader from "@/components/SiteHeader";
import PathMap, { type MapMotion } from "@/components/path/PathMap";
import { ContinueBar, LessonDetail } from "@/components/path/Panels";
import { usePathData } from "@/components/path/usePathData";
import { useAuth } from "@/hooks/useAuth";
import { prewarmSimulator } from "@/lib/sim-status";
import { pathHref } from "@/lib/path/state";

export default function LearnPage() {
  const { user } = useAuth();
  const { view, loading, problemsLoaded, error, retrying, retry, justDone, xp } = usePathData(user?.id);
  const [picked, setPicked] = useState<string | null>(null);
  const [fromUrl, setFromUrl] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    prewarmSimulator();
    setFromUrl(new URLSearchParams(window.location.search).get("lesson"));
  }, []);

  const known = (k: string | null) => !!k && view.lessons.some((l) => l.key === k);
  const selectedKey = picked ?? (known(fromUrl) ? fromUrl : view.current?.key ?? null);
  const selected = view.lessons.find((l) => l.key === selectedKey) ?? null;

  const select = useCallback((key: string) => {
    setPicked(key);
    window.history.replaceState(null, "", pathHref(key));
  }, []);

  // Coming back from a lesson: bring its node into view.
  useEffect(() => {
    if (!fromUrl || !problemsLoaded) return;
    document.querySelector(`[data-lesson="${CSS.escape(fromUrl)}"]`)?.scrollIntoView({ block: "center" });
  }, [fromUrl, problemsLoaded]);

  // The entry draw and the "just finished" pulse play once, after the first full load.
  const ready = problemsLoaded && view.progressKnown;
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setSettled(true), 1500);
    return () => window.clearTimeout(t);
  }, [ready]);
  const motion = useMemo<MapMotion>(
    () => {
      const finished = new Set(justDone);
      return ready && !settled ? { justDone: finished, drawCurrentModule: true, finished } : { justDone: new Set<string>(), drawCurrentModule: false, finished };
    },
    [ready, settled, justDone],
  );

  const jump = useCallback((moduleId: string) => {
    const el = document.getElementById(`module-${moduleId}`);
    if (!el) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    el.querySelector<HTMLButtonElement>("button[data-lesson]")?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-void font-ui text-bright">
      <ScrollUnlock />
      <SiteHeader>
        {xp != null && <span className="hidden rounded-full border border-phosphor/25 bg-phosphor/10 px-3 py-1 font-term text-caption text-phosphor sm:inline">{xp} XP</span>}
      </SiteHeader>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <header className="mb-6 max-w-2xl">
          <h1 className="font-display text-heading text-bright">Learning path</h1>
          <p className="mt-2 text-body text-pale">
            Read a chapter, then practise it in Verilog. One path, from what a bit is to a working CPU.
          </p>
          <p className="mt-2 text-small text-ghost">
            Planning a career? See the <Link href="/academy/roadmap" className="text-info underline-offset-2 hover:underline">VLSI career roadmap</Link>.
          </p>
        </header>

        {error && (
          <div role="alert" className="mb-4 flex flex-col gap-3 rounded-lg border border-warn/40 bg-warn/5 p-4 text-small text-pale sm:flex-row sm:items-center sm:justify-between">
            <p>
              {view.progressKnown
                ? "Part of the path didn't load, so some problems are missing."
                : "Your progress didn't load, so nothing is shown as done or locked yet. The chapters still open."}
            </p>
            <button type="button" onClick={() => void retry()} disabled={retrying}
              className="min-h-[44px] shrink-0 rounded-md border border-warn/50 px-4 text-warn hover:bg-warn/10 disabled:opacity-60">
              {retrying ? "Trying again…" : "Try again"}
            </button>
          </div>
        )}

        <ContinueBar view={view} loading={loading} onJump={jump} />

        <div className="mt-10 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
          <PathMap
            levels={view.levels}
            currentKey={view.current?.key ?? null}
            selectedKey={selectedKey}
            onSelect={select}
            problemsLoaded={problemsLoaded}
            motion={motion}
            inlineDetail={<div className="mb-2 ml-12 rounded-lg border border-rim bg-pit/60"><LessonDetail lesson={selected} view={view} idPrefix="inline-detail" /></div>}
          />
          <aside aria-label="Selected lesson" className="hidden lg:block">
            <div className="sticky top-20 rounded-xl border border-rim bg-pit/60">
              <LessonDetail lesson={selected} view={view} idPrefix="side-detail" />
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
