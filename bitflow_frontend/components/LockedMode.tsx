"use client";
/**
 * components/LockedMode.tsx — the locked view of a running mock interview or verified assessment (lib/lock.ts).
 * Wraps every page (app/layout.tsx). While a locked attempt runs:
 *   - its problems and its report show only in fullscreen, behind an "Enter locked mode" gate, with a slim bar
 *     (time left, its problems, strikes, End test) in place of the rest of the site;
 *   - any other page is replaced by a way back to the test;
 *   - this tab holds the attempt's lease (claim, then a heartbeat); Submits need it (the bf_lock cookie);
 *   - leaving the page, or leaving fullscreen for longer than a few seconds, is a strike, and so is opening the test
 *     in a second tab or device; each gets a warning, and the third ends the attempt;
 *   - text outside the editors can't be selected, copied or right-clicked (the editors keep their own copy and paste).
 * Older, unlocked attempts and learners under 18 (whose mocks aren't locked) see the site as before.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { formatDuration, useServerClock } from "@/app/contests/clock";
import { BEAT_MS, FULLSCREEN_GRACE_MS, STRIKES_TO_END, STRIKE_DEBOUNCE_MS, STRIKE_TEXT, newTabId, type StrikeKind } from "@/lib/lock";

type Active = {
  id: string; endsAt: string; skill: string | null; locked?: boolean; strikes?: number;
  problems: { slug: string; title: string; href: string }[];
};
type Phase = "gate" | "in" | "away" | "taken";

// One per page load: client-side navigation keeps it, a reload or a duplicated tab gets a new one.
const TAB = typeof window === "undefined" ? "" : newTabId();
const btn = "px-3 py-1.5 rounded-lg border text-[12px] disabled:opacity-50";

export default function LockedMode({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [active, setActive] = useState<Active | null>(null);
  const [serverNow, setServerNow] = useState<string>();
  const now = useServerClock(serverNow);
  const [phase, setPhase] = useState<Phase>("gate");
  const [everIn, setEverIn] = useState(false);
  const [strikes, setStrikes] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const claimed = useRef(false);
  const lastStrike = useRef(0);
  const leaving = useRef(false);

  // The running attempt, checked on every navigation (cheap: MockBanner asks the same).
  useEffect(() => {
    let live = true;
    fetch("/api/interview/mock").then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!live) return;
      const a: Active | null = d?.active ?? null;
      setActive(a?.locked ? a : null);
      setServerNow(d?.now);
      if (a?.locked) setStrikes((s) => Math.max(s, a.strikes ?? 0));
    }).catch(() => {});
    return () => { live = false; };
  }, [pathname]);

  const id = active?.id ?? null;
  const report = id ? `/interview/mock/${id}` : "";
  const allowed = !!active && (pathname === report || active.problems.some((p) => pathname === p.href || pathname.startsWith(`${p.href}/`)));

  const post = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const r = await fetch(`/api/interview/mock/${encodeURIComponent(id!)}/lock`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, tab: TAB, ...extra }),
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [id]);

  /** The attempt is over (time, End test or the third strike): leave fullscreen and show the report. */
  const finish = useCallback((why?: string) => {
    claimed.current = false;
    setActive(null);
    setPhase("gate");
    setEverIn(false);
    if (why) setNotice(why);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (id) router.push(`/interview/mock/${id}`);
  }, [id, router]);

  const strike = useCallback(async (kind: StrikeKind) => {
    if (!claimed.current || leaving.current) return;
    const t = Date.now();
    if (t - lastStrike.current < STRIKE_DEBOUNCE_MS) return;
    lastStrike.current = t;
    const { status, body } = await post("strike", { kind }).catch(() => ({ status: 0, body: {} as Record<string, unknown> }));
    if (status === 409 && body.takenOver) { claimed.current = false; setPhase("taken"); return; }
    if (typeof body.strikes === "number") setStrikes(body.strikes);
    if (body.ended) { finish(`The test ended: ${STRIKES_TO_END} strikes.`); return; }
    if (body.struck) setWarning(`Strike ${body.strikes} of ${STRIKES_TO_END}: you ${STRIKE_TEXT[kind]}. The ${STRIKES_TO_END === 3 ? "third" : `${STRIKES_TO_END}th`} ends the test.`);
  }, [post, finish]);

  async function enter() {
    setBusy(true);
    setNotice(null);
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch {
      setNotice("The browser didn't allow fullscreen. Allow it for this site, or use a computer or tablet browser.");
      setBusy(false);
      return;
    }
    // Chromium: Esc alone no longer leaves fullscreen (holding it still does), so a stray Esc in the editor is harmless.
    try { await (navigator as unknown as { keyboard?: { lock?: (k: string[]) => Promise<void> } }).keyboard?.lock?.(["Escape"]); } catch { /* not supported */ }
    if (!claimed.current) {
      const { status, body } = await post("claim").catch(() => ({ status: 0, body: {} as Record<string, unknown> }));
      if (status === 409 && body.ended) { setBusy(false); finish(body.endReason === "strikes" ? `The test ended: ${STRIKES_TO_END} strikes.` : undefined); return; }
      if (status !== 200) { setNotice("Couldn't start locked mode. Check your connection and try again."); setBusy(false); return; }
      claimed.current = true;
      lastStrike.current = 0;
      if (typeof body.strikes === "number") setStrikes(body.strikes);
      if (body.struck) setWarning(`Strike ${body.strikes} of ${STRIKES_TO_END}: ${body.kind === "second-tab" ? "the test was open in another tab or device" : "the test was left without locked mode"}. The ${STRIKES_TO_END === 3 ? "third" : `${STRIKES_TO_END}th`} ends the test.`);
    }
    setEverIn(true);
    setPhase("in");
    setBusy(false);
  }

  // Heartbeat while this tab holds the lease; release it when the page goes away (a reload isn't a second tab).
  useEffect(() => {
    if (!id || phase === "gate" || phase === "taken" || !claimed.current) return;
    const beat = () => post("beat").then(({ status, body }) => {
      if (status === 409 && body.takenOver) { claimed.current = false; setPhase("taken"); }
      else if (status === 409 && body.ended) finish(body.endReason === "strikes" ? `The test ended: ${STRIKES_TO_END} strikes.` : undefined);
      else if (typeof body.strikes === "number") setStrikes(body.strikes);
    }).catch(() => {});
    const t = setInterval(beat, BEAT_MS);
    const release = () => {
      leaving.current = true;
      navigator.sendBeacon?.(`/api/interview/mock/${encodeURIComponent(id)}/lock`, new Blob([JSON.stringify({ action: "release", tab: TAB })], { type: "application/json" }));
    };
    window.addEventListener("pagehide", release);
    return () => { clearInterval(t); window.removeEventListener("pagehide", release); };
  }, [id, phase, post, finish]);

  // Breaks: leaving the page counts at once; leaving fullscreen after a short grace, unless it was the same break.
  // Keyed on `engaged`, not the phase, so going "in" ↔ "away" keeps the grace timer.
  const engaged = phase === "in" || phase === "away";
  useEffect(() => {
    if (!id || !engaged) return;
    let grace: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => { if (document.visibilityState === "hidden") strike("left"); };
    // A native confirm/alert (e.g. "End now?") blocks the page and its focus events arrive after it closes: they
    // aren't leaving the test. Each dialog opens a short window in which blur is ignored.
    let dialogUntil = 0;
    const natives = { confirm: window.confirm, alert: window.alert, prompt: window.prompt };
    const quiet = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A): R => {
      try { return fn.apply(window, a); } finally { dialogUntil = Date.now() + 1_500; }
    };
    window.confirm = quiet(natives.confirm);
    window.alert = quiet(natives.alert);
    window.prompt = quiet(natives.prompt);
    const onBlur = () => {
      // Focus moving into an embedded frame on the page, or a native dialog, isn't leaving it.
      if (document.activeElement instanceof HTMLIFrameElement || Date.now() < dialogUntil) return;
      strike("left");
    };
    const onFullscreen = () => {
      if (document.fullscreenElement) { if (grace) clearTimeout(grace); grace = undefined; setPhase("in"); return; }
      const awayAt = Date.now();
      setPhase("away");
      grace = setTimeout(() => {
        if (lastStrike.current >= awayAt || document.visibilityState === "hidden") return;   // already counted as leaving
        strike("fullscreen");
      }, FULLSCREEN_GRACE_MS);
    };
    // Nothing outside the editors can be selected, copied or right-clicked (so a problem can't be copied out).
    const inEditor = (e: Event) => e.target instanceof Element && !!e.target.closest(".monaco-editor, input, textarea");
    const noCopy = (e: Event) => { if (!inEditor(e)) e.preventDefault(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", noCopy, true);
    document.addEventListener("cut", noCopy, true);
    document.addEventListener("contextmenu", noCopy, true);
    document.documentElement.classList.add("bf-locked");
    return () => {
      if (grace) clearTimeout(grace);
      Object.assign(window, natives);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", noCopy, true);
      document.removeEventListener("cut", noCopy, true);
      document.removeEventListener("contextmenu", noCopy, true);
      document.documentElement.classList.remove("bf-locked");
    };
  }, [id, engaged, strike]);

  // Time's up.
  const left = active ? new Date(active.endsAt).getTime() - now : 0;
  useEffect(() => { if (active && claimed.current && left <= 0) finish("Time's up."); }, [active, left, finish]);

  if (!active) {
    return <>{children}{notice && <Toast text={notice} onClose={() => setNotice(null)} />}</>;
  }
  const what = active.skill ? "assessment" : "mock interview";

  if (!allowed) {
    return (
      <main className="min-h-screen bg-void flex items-center justify-center p-6 font-mono">
        <div className="max-w-md space-y-3 text-center">
          <h1 className="text-bright text-lg">You&apos;re in a locked {what}</h1>
          <p className="text-ghost text-[13px]">The rest of BitFlow opens again when it ends. {formatDuration(left)} left.</p>
          <ul className="text-[13px] space-y-1">
            {active.problems.map((p) => <li key={p.slug}><Link href={p.href} className="text-info hover:underline">{p.title}</Link></li>)}
          </ul>
          <Link href={report} className="inline-block text-dim text-[12px] hover:text-ghost">The {what}&apos;s page</Link>
        </div>
      </main>
    );
  }

  const inert = phase !== "in" ? ({ inert: "", "aria-hidden": true } as Record<string, unknown>) : {};
  return (
    <>
      <style>{`html.bf-locked body{user-select:none;-webkit-user-select:none}html.bf-locked .monaco-editor,html.bf-locked input,html.bf-locked textarea{user-select:text;-webkit-user-select:text}`}</style>
      {everIn && <div className="contents" {...inert}>{children}</div>}

      {phase === "in" && (
        <nav aria-label={`Locked ${what}`} className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-full border border-phosphor/50 bg-pit shadow-2xl font-mono text-[12px] text-pale max-w-[95vw]">
          <span className="text-phosphor" aria-live="off">{formatDuration(left)}</span>
          {active.problems.map((p, i) => (
            <Link key={p.slug} href={p.href} title={p.title} className={pathname.startsWith(p.href) ? "text-bright underline" : "hover:text-bright"}>Q{i + 1}</Link>
          ))}
          <Link href={report} className="hover:text-bright">Report</Link>
          <span className={strikes ? "text-danger" : "text-dim"} title="Leaving the page or fullscreen is a strike">{strikes}/{STRIKES_TO_END} strikes</span>
        </nav>
      )}

      {phase !== "in" && (
        <div role="dialog" aria-modal="true" aria-labelledby="bf-lock-title" className="fixed inset-0 z-[70] bg-void flex items-center justify-center p-6 font-mono">
          <div className="max-w-lg space-y-3 border border-phosphor/40 rounded-xl bg-pit p-5">
            <h2 id="bf-lock-title" className="text-bright text-[15px]">
              {phase === "taken" ? `This ${what} is open somewhere else` : phase === "away" ? "Back to fullscreen" : `Locked ${what}`}
            </h2>
            {phase === "taken" ? (
              <p className="text-[12.5px] text-pale">It was opened in another tab or on another device, which now holds it. Submits only count from there. Continuing here takes it back, and that counts as a strike.</p>
            ) : phase === "away" ? (
              <p className="text-[12.5px] text-pale">You left fullscreen. Go back within {FULLSCREEN_GRACE_MS / 1000} seconds and it doesn&apos;t count as a strike.</p>
            ) : (
              <ul className="text-[12.5px] text-pale list-disc pl-5 space-y-1">
                <li>The {what} runs fullscreen, in this tab only. Submits from any other tab or device are refused.</li>
                <li>Leaving it (another tab, window or app), leaving fullscreen, or opening it somewhere else is a strike. You&apos;ll get a warning each time; the {STRIKES_TO_END === 3 ? "third" : `${STRIKES_TO_END}th`} ends the {what}{active.skill ? ", and it doesn't pass" : ""}.</li>
                <li>Pasting from outside the editor and copying the problem out are turned off.</li>
                <li>{formatDuration(left)} left. Strikes so far: {strikes} of {STRIKES_TO_END}.</li>
              </ul>
            )}
            {notice && <p role="alert" className="text-[12px] text-danger">{notice}</p>}
            <button autoFocus onClick={enter} disabled={busy} className={`${btn} border-phosphor/60 text-phosphor hover:bg-phosphor/10`}>
              {busy ? "Starting…" : phase === "taken" ? "Continue here (a strike)" : phase === "away" ? "Return to fullscreen" : "Enter locked mode"}
            </button>
          </div>
        </div>
      )}

      {warning && phase === "in" && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="bf-strike" className="fixed inset-0 z-[80] bg-void/80 flex items-center justify-center p-6 font-mono">
          <div className="max-w-md space-y-3 border border-danger/60 rounded-xl bg-pit p-5">
            <p id="bf-strike" className="text-[13px] text-bright">{warning}</p>
            <button autoFocus onClick={() => setWarning(null)} className={`${btn} border-rim text-pale hover:text-bright`}>Back to the {what}</button>
          </div>
        </div>
      )}
    </>
  );
}

function Toast({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div role="status" className="fixed bottom-4 right-4 z-[60] flex items-center gap-3 px-3 py-2 rounded-lg border border-rim bg-pit shadow-2xl font-mono text-[12px] text-pale">
      {text}<button onClick={onClose} className="text-dim hover:text-bright" aria-label="Dismiss">×</button>
    </div>
  );
}
