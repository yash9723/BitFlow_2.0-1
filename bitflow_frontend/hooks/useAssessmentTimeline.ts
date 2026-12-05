"use client";
/**
 * hooks/useAssessmentTimeline.ts — records the editor timeline (lib/timeline.ts) on a problem page, but only while
 * a verified assessment that sets this problem is running. The learner agreed to it when starting the assessment
 * (app/skills), and the page says it's recording. Nothing is recorded otherwise, and nothing leaves the page
 * except to the assessment's own timeline route.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { editor as MonacoEditorNS } from "monaco-editor";
import { pushEvent, type TimelineEvent, type TimelineFile } from "@/lib/timeline";

type Active = { id: string; skill: string | null; recorded?: boolean; problems: { slug: string }[] };
type Ed = MonacoEditorNS.IStandaloneCodeEditor;

const FLUSH_MS = 10_000;

export function useAssessmentTimeline(slug: string) {
  const [mockId, setMockId] = useState<string | null>(null);
  const editors = useRef<Partial<Record<TimelineFile, Ed>>>({});
  const [mounts, setMounts] = useState(0);
  const buf = useRef<TimelineEvent[]>([]);

  useEffect(() => {
    let live = true;
    setMockId(null);
    fetch("/api/interview/mock").then((r) => (r.ok ? r.json() : null)).then((d) => {
      const a: Active | null = d?.active ?? null;
      if (live && (a?.skill || a?.recorded) && a.problems.some((p) => p.slug === slug)) setMockId(a.id);
    }).catch(() => {});
    return () => { live = false; };
  }, [slug]);

  const onMount = useMemo(() => ({
    d: (ed: Ed) => { editors.current.d = ed; setMounts((n) => n + 1); },
    t: (ed: Ed) => { editors.current.t = ed; setMounts((n) => n + 1); },
  }), []);

  const flush = useCallback((closing = false) => {
    if (!mockId || !buf.current.length) return;
    const events = buf.current;
    buf.current = [];
    const url = `/api/interview/mock/${encodeURIComponent(mockId)}/timeline`;
    const body = JSON.stringify({ slug, events });
    if (closing && navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) return;
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: closing && body.length < 60_000 })
      .catch(() => { buf.current = [...events, ...buf.current]; });   // offline for a moment: try again next time
  }, [mockId, slug]);

  useEffect(() => {
    if (!mockId) return;
    const off: { dispose(): void }[] = [];
    for (const f of ["d", "t"] as const) {
      const ed = editors.current[f], model = ed?.getModel();
      if (!ed || !model) continue;
      pushEvent(buf.current, { t: Date.now(), k: "o", f, x: model.getValue() });
      off.push(ed.onDidChangeModelContent((e) => {
        const t = Date.now();
        // Offsets are into the text before this change; applying from the end keeps the earlier ones valid.
        for (const c of [...e.changes].sort((a, b) => b.rangeOffset - a.rangeOffset)) {
          pushEvent(buf.current, { t, k: "e", f, o: c.rangeOffset, l: c.rangeLength, x: c.text });
        }
      }));
      off.push(ed.onDidPaste((e) => pushEvent(buf.current, { t: Date.now(), k: "p", f, n: model.getValueLengthInRange(e.range) })));
    }

    let away = document.visibilityState === "hidden";
    const leave = () => { if (!away) { away = true; buf.current.push({ t: Date.now(), k: "b" }); flush(true); } };
    const back = () => { if (away) { away = false; buf.current.push({ t: Date.now(), k: "v" }); } };
    const onVisibility = () => (document.visibilityState === "hidden" ? leave() : back());
    const onHide = () => flush(true);
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    const timer = setInterval(() => flush(), FLUSH_MS);
    return () => {
      for (const d of off) d.dispose();
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      clearInterval(timer);
      flush(true);
    };
  }, [mockId, mounts, flush]);

  return { recording: !!mockId, onDesignMount: onMount.d, onTestbenchMount: onMount.t };
}
