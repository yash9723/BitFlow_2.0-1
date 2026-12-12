"use client";
/**
 * components/settings/ui.tsx — the few pieces every /settings section is built from, so they all read one way:
 * a titled group of rows with hairline dividers, a row (label and hint left, control right), a free block, and the
 * save bar that appears while a form has unsaved changes. `flashTarget` scrolls to an anchor and lights it briefly
 * (the "Find a setting" box and links with #anchor).
 */
import { useEffect } from "react";

export function SettingsGroup({ id, title, description, tone, children }: {
  id?: string; title: string; description?: React.ReactNode; tone?: "danger"; children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined}
             className={`settings-target scroll-mt-24 rounded-xl border bg-pit overflow-hidden ${tone === "danger" ? "border-danger/40" : "border-rim"}`}>
      <header className={`px-5 pt-4 pb-3 border-b ${tone === "danger" ? "border-danger/30" : "border-rim/70"}`}>
        <h3 id={id ? `${id}-title` : undefined} className={`text-[13.5px] font-semibold ${tone === "danger" ? "text-danger" : "text-bright"}`}>{title}</h3>
        {description && <p className="mt-0.5 text-[12px] text-ghost leading-relaxed">{description}</p>}
      </header>
      <div className="divide-y divide-rim/60">{children}</div>
    </section>
  );
}

/** One setting. `stack` puts a wide control (a form, a gallery) under the label instead of beside it. */
export function SettingRow({ label, hint, children, stack, id }: {
  label: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode; stack?: boolean; id?: string;
}) {
  return (
    <div id={id} className={`settings-target scroll-mt-24 px-5 py-3.5 flex gap-x-6 gap-y-2.5 ${stack ? "flex-col" : "flex-col sm:flex-row sm:items-center"}`}>
      <div className="flex-1 min-w-0">
        <div className="text-[12.5px] text-bright">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] text-ghost leading-relaxed">{hint}</div>}
      </div>
      {children !== undefined && <div className={stack ? "" : "shrink-0"}>{children}</div>}
    </div>
  );
}

export function SettingBlock({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`px-5 py-4 ${className}`}>{children}</div>;
}

/** Sticky at the bottom of the content while there are unsaved changes; warns before leaving the page. */
export function SaveBar({ dirty, saving, onSave, onDiscard, saveLabel = "Save changes" }: { dirty: boolean; saving?: boolean; onSave: () => void; onDiscard: () => void; saveLabel?: string }) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    // In-app links don't fire beforeunload, so ask before one leaves this page.
    const guard = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const to = new URL(a.href, location.href);
      if (to.origin !== location.origin || to.pathname === location.pathname) return;
      if (!confirm("You have unsaved changes. Leave without saving?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", guard, true); };
  }, [dirty]);
  if (!dirty) return null;
  return (
    <div role="region" aria-label="Unsaved changes"
         className="sticky bottom-4 z-30 mt-4 flex items-center gap-3 rounded-xl border border-phosphor/40 bg-shaft/95 backdrop-blur px-4 py-2.5 shadow-[0_8px_30px_rgb(0_0_0/0.35)]">
      <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-warn" />
      <span className="flex-1 text-[12px] text-pale">You have unsaved changes.</span>
      <button type="button" onClick={onDiscard} disabled={saving}
              className="px-3 py-1.5 rounded-md text-[12px] text-ghost hover:text-bright disabled:opacity-50">Discard</button>
      <button type="button" onClick={onSave} disabled={saving}
              className="px-3.5 py-1.5 rounded-md bg-phosphor text-void text-[12px] font-semibold disabled:opacity-60">{saving ? "Saving…" : saveLabel}</button>
    </div>
  );
}

/** Scroll to the element with this id and light it for a moment. */
export function flashTarget(id: string) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el.removeAttribute("data-flash");
  void el.offsetWidth;
  el.setAttribute("data-flash", "");
  setTimeout(() => el.removeAttribute("data-flash"), 1800);
  return true;
}

/** Small shared control styles. */
export const fieldClass = "w-full bg-void border border-rim rounded-md px-3 py-1.5 text-[12.5px] text-bright placeholder:text-dim focus:outline-none focus:border-phosphor/60";
export const buttonClass = "inline-flex items-center justify-center px-3.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors disabled:opacity-50";
