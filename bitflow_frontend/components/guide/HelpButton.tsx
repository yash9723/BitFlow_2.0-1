"use client";
/**
 * components/guide/HelpButton.tsx — the "?" in the site header and the IDE toolbars: the guide's tasks for the page you're on, each
 * with its tour. The guide's text is loaded the first time it's opened. Not shown where answers count against a clock.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GRADED, tourOf, type Chapter } from "@/lib/guide/types";

export default function HelpButton({ className = "flex" }: { className?: string }) {
  const pathname = usePathname() ?? "/", [open, setOpen] = useState(false), [chapters, setChapters] = useState<Chapter[] | null>(null), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    import("@/content/guide").then((m) => setChapters(m.CHAPTERS), () => setChapters([]));
    const away = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent) { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } } else if (!box.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", away); window.addEventListener("keydown", away);
    return () => { window.removeEventListener("mousedown", away); window.removeEventListener("keydown", away); };
  }, [open]);
  if (GRADED.test(pathname)) return null;
  // Tasks on this very page, or failing that in this part of the site (any problem page shows the ones about problems).
  const all = (chapters ?? []).flatMap((c) => c.tasks.map((t) => ({ c, t, at: t.page.split("?")[0] }))), here = all.filter((x) => x.at === pathname), part = pathname.split("/")[1];
  const list = here.length ? here : all.filter((x) => part && x.at.split("/")[1] === part);
  // Drawn on the page itself: the toolbars clip what's inside them.
  const r = open ? button.current?.getBoundingClientRect() : null, wide = Math.min(340, typeof window === "undefined" ? 340 : window.innerWidth - 24);
  return (<>
      <button data-guide-help ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Help with this page" title="Help with this page"
        className={`${className} h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rim font-mono text-[13px] text-ghost hover:border-muted hover:text-bright`}>?</button>
      {open && r && createPortal(
        <div ref={box} data-guide-help role="dialog" aria-label="Help with this page" className="fixed z-[70] max-h-[70vh] overflow-y-auto rounded-xl border border-rim bg-pit p-4 font-display text-[15px] font-normal text-pale shadow-2xl"
          style={{ width: wide, top: r.bottom + 8, left: Math.max(12, Math.min(window.innerWidth - wide - 12, r.left)) }}>
          {!chapters ? <p className="text-ghost">Loading the guide…</p> : <>
            {list.length ? <><p className="text-[13px] text-ghost">Pick one, and it points at the real buttons while you do it.</p>
              <ul className="mt-2 space-y-0.5">{list.map(({ c, t }) => <li key={c.slug + t.id}><a href={tourOf(c.slug, t)} className="-mx-2 block rounded-lg px-2 py-1.5 text-bright hover:bg-shaft hover:text-phosphor">{t.title}</a></li>)}</ul></>
              : <p>There&apos;s nothing in the guide about this page yet.</p>}
            <p className="mt-3 border-t border-rim/60 pt-3 text-[14px]"><Link href={list.length ? `/guide/${list[0].c.slug}` : "/guide"} className="text-info hover:underline">{list.length ? "Read these in the guide" : "Open the user guide"}</Link></p>
          </>}
        </div>, document.body)}
  </>);
}
