"use client";
/**
 * components/guide/Tour.tsx — a guide task on the page it's about: a ring round the real control and a card that says what to do. The
 * person does every step themselves; the tour only watches, and moves on when what the step promises is there (lib/guide/types.ts).
 * Above everything else, so it can point into the search box (z-100) and dialogs. Loaded by TourLoader.tsx. Where it is, is kept in this tab only.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import CopyCode from "@/components/guide/CopyCode";
import Rich from "@/components/guide/Rich";
import { CHAPTERS } from "@/content/guide";
import { findTarget } from "@/lib/guide/find";
import type { Target } from "@/lib/guide/types";

export const TOUR_KEY = "bf_guide_tour";
const BUTTON = "rounded-md border border-rim px-3 py-1.5 text-[13px] text-pale hover:border-ghost hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

type Box = { x: number; y: number; w: number; h: number };
/** Where the card goes: beside the control, never on it. When there's only something to look at, in the far corner, out of the way, if that's clear of it. Always on the screen, even when the control isn't. */
function place(b: Box | null, w: number, h: number, look: boolean) {
  const vw = window.innerWidth, vh = window.innerHeight, gap = 16, edge = 12, fit = (v: number, max: number) => Math.max(edge, Math.min(max - edge, v));
  const x = b ? fit(b.x + b.w / 2 - w / 2, vw - w) : vw - w - edge, y = b ? fit(b.y, vh - h) : vh - h - edge;
  const corner = { left: b && b.x + b.w / 2 > vw / 2 ? edge : Math.max(edge, vw - w - edge), top: b && b.y + b.h / 2 > vh / 2 ? edge : vh - h - edge };
  if (!b) return { left: x, top: y };
  if (look && (corner.left >= b.x + b.w + gap || corner.left + w + gap <= b.x || corner.top >= b.y + b.h + gap || corner.top + h + gap <= b.y)) return corner;
  if (b.y + b.h + gap + h <= vh - edge) return { left: x, top: Math.max(edge, b.y + b.h + gap) };
  if (b.y - gap - h >= edge) return { left: x, top: Math.min(vh - h - edge, b.y - gap - h) };
  if (b.x + b.w + gap + w <= vw - edge) return { left: Math.max(edge, b.x + b.w + gap), top: y };
  if (b.x - gap - w >= edge) return { left: Math.min(vw - w - edge, b.x - gap - w), top: y };
  return corner;
}

/** Where someone is, for this tab. `acted`: they've done the step, and the page may be loading again because of it. */
const save = (id: string, at: number, acted: boolean) => { try { sessionStorage.setItem(TOUR_KEY, JSON.stringify({ id, at, acted })); } catch { /* the tour just starts again */ } };

export default function Tour({ id, onClose }: { id: string; onClose: () => void }) {
  const [slug, taskId] = id.split("."), task = CHAPTERS.find((c) => c.slug === slug)?.tasks.find((t) => t.id === taskId);
  const [was] = useState(() => { try { const s = JSON.parse(sessionStorage.getItem(TOUR_KEY) ?? "{}"); return s.id === id ? { at: Number(s.at) || 0, acted: !!s.acted } : { at: 0, acted: false }; } catch { return { at: 0, acted: false }; } });
  const [at, setAt] = useState(was.at), [acted, setActed] = useState(was.acted);
  const [box, setBox] = useState<Box | null>(null), moved = useRef<{ to?: Target; y: number; own: boolean }>({ y: 0, own: false }), card = useRef<HTMLDivElement>(null);
  const step = task?.steps[at], last = !!task && at === task.steps.length - 1, finished = last && acted;
  const signIn = usePathname() === "/login" && !task?.page.startsWith("/login"), typing = step?.do === "code" || (typeof step?.do === "object" && ("fill" in step.do || "edit" in step.do));
  const target = signIn ? undefined : finished && step?.see ? step.see : step?.at;      // pressing a button can rename it, so then follow what it became
  const go = useCallback((n: number) => { setAt(n); setActed(false); }, []);

  useEffect(() => save(id, at, acted), [id, at, acted]);
  const [tall, setTall] = useState(220);
  useLayoutEffect(() => { if (card.current) setTall(card.current.offsetHeight); }, [at, finished, signIn, !box]);
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [onClose]);

  // Follow the control: pages move, load and scroll. It's scrolled to once, and again if the page grows above it, until they scroll themselves.
  useEffect(() => {
    if (!target) { setBox(null); return; } let raf = 0, seen = 0;
    const look = (t: number) => {
      raf = requestAnimationFrame(look); if (t - seen < 120) return; seen = t;
      const el = findTarget(target); if (!el) { setBox(null); return; }
      let y = el.getBoundingClientRect().y + window.scrollY; for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) y += p.scrollTop;      // where it is however far things are scrolled
      const m = moved.current; if (m.to !== target || (!m.own && Math.abs(y - m.y) > 40)) {
        moved.current = { to: target, y, own: false }; const margin = el.style.scrollMarginTop, big = el.getBoundingClientRect().height + 2 * ((card.current?.offsetHeight ?? 220) + 28) > window.innerHeight;
        el.style.scrollMarginTop = "72px";      // a big one goes to the top, below the site's bar, so the card has room under it
        el.scrollIntoView({ block: big ? "start" : "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); el.style.scrollMarginTop = margin;
      }
      const r = el.getBoundingClientRect(); setBox((b) => (b && Math.abs(b.x - r.x) + Math.abs(b.y - r.y) + Math.abs(b.w - r.width) + Math.abs(b.h - r.height) < 1 ? b : { x: r.x, y: r.y, w: r.width, h: r.height }));
    };
    const own = () => { moved.current.own = true; }, theirs = ["wheel", "touchmove", "keydown", "pointerdown"]; for (const k of theirs) window.addEventListener(k, own, { capture: true, passive: true });
    raf = requestAnimationFrame(look); return () => { cancelAnimationFrame(raf); for (const k of theirs) window.removeEventListener(k, own, { capture: true }); };
  }, [target, at]);

  // What the person does, wherever they do it from (Ctrl+Enter counts as Run): the step is done when what it promises is there.
  useEffect(() => {
    const spot = step?.at; if (!step?.do || !spot) return; let late: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      if (e.type === "keydown" && !(typeof step.do === "object" && "press" in step.do && (e as KeyboardEvent).key === step.do.press)) return;
      if (findTarget(spot)?.contains(e.target as Node)) { save(id, at, true); late = setTimeout(() => setActed(true)); }      // saved at once: a search loads the page again. Noted after the page's own handlers: drawing in the middle of them can put a box's old text back
    };
    const kinds = ["click", "input", "change", "keydown"]; for (const k of kinds) document.addEventListener(k, on, true);
    return () => { clearTimeout(late); for (const k of kinds) document.removeEventListener(k, on, true); };      // leaving a box for Next also counts as using it, and must not count for the next step
  }, [step, id, at]);
  useEffect(() => {
    if (!step?.do || last || (typing && !step.see)) return;      // someone typing says themselves when they've finished
    const was = step.see ? !!findTarget(step.see) : false;
    const t = setInterval(() => { if (step.see ? findTarget(step.see) && (acted || !was) : acted) { clearInterval(t); go(at + 1); } }, 250);
    return () => clearInterval(t);
  }, [step, acted, at, last, go, typing]);

  if (!task || !step) return null;
  const pad = 6, wide = Math.min(360, window.innerWidth - 24);
  return (
    <div data-guide-tour className="font-display font-normal">
      {box && <div aria-hidden className="pointer-events-none fixed z-[110] rounded-lg border-2 border-phosphor shadow-[0_0_0_4px_rgb(var(--bf-phosphor)/.2)] motion-safe:transition-all motion-safe:duration-200" style={{ left: box.x - pad, top: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad }} />}
      <div ref={card} tabIndex={-1} role="dialog" aria-label={`Guide: ${task.title}`} className="fixed z-[111] rounded-xl border border-rim bg-pit p-4 text-[15px] leading-relaxed text-pale shadow-2xl outline-none"
        style={{ width: wide, ...place(box, wide, tall, !step.do) }}>
        <div className="flex items-baseline justify-between gap-3 text-[13px] text-ghost"><span>{task.title}</span><span className="tabular-nums">{at + 1} of {task.steps.length}</span></div>
        <p aria-live="polite" className="mt-2">{signIn ? "Sign in, or make a free account. Then this carries on from here." : <Rich text={step.say} />}</p>
        {(step.code ?? step.run ?? step.file?.[1]) && !signIn && <div className="mt-3"><CopyCode key={at} code={(step.code ?? step.run ?? step.file?.[1])!} title={step.run ? "In a terminal" : step.file?.[0]} /></div>}
        {finished && <p className="mt-2 text-phosphor">That&apos;s the whole task.</p>}
        {!box && !signIn && target && <p className="mt-2 text-[13px] text-warn">It isn&apos;t on this page yet. If it doesn&apos;t appear, <a href={task.page} className="underline">go back to where this starts</a>.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {at > 0 && !signIn && <button type="button" className={BUTTON} onClick={() => go(at - 1)}>Back</button>}
          {!signIn && <button type="button" className={`${BUTTON} border-phosphor/60 text-phosphor`} onClick={() => (last ? onClose() : go(at + 1))}>{last ? "Done" : step.do && !typing ? "Skip this step" : "Next"}</button>}
          {!last && <button type="button" className={`${BUTTON} ml-auto border-transparent`} onClick={onClose}>Close</button>}
        </div>
      </div>
    </div>
  );
}
