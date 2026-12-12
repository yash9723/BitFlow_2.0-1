"use client";
/**
 * components/admin/AdminShell.tsx — the staff console frame: a sidebar of the sections this role may open
 * (lib/admin-sections.ts), a jump box ("/" focuses it) that finds a section or any account by username, and the
 * redirect from the old hash links (/admin#reports → /admin/reports).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ADMIN_GROUPS, adminHref, isAdminSection, sectionsFor, type AdminSectionId } from "@/lib/admin-sections";

interface Hit { label: string; sub: string; href: string }

function JumpBox({ role }: { role: string }) {
  const router = useRouter();
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [people, setPeople] = useState<Hit[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !t?.closest("input, textarea, select, [contenteditable=true]")) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim().replace(/^@/, "");
    if (term.length < 2) { setPeople([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/admin/users?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { users?: { id: string; username: string; role: string; bannedAt: string | null }[] } | null) =>
          setPeople((d?.users ?? []).slice(0, 6).map((u) => ({
            label: `@${u.username}`, sub: [u.role !== "STUDENT" ? u.role.toLowerCase() : "", u.bannedAt ? "suspended" : ""].filter(Boolean).join(" · ") || "account",
            href: `/admin/users/${u.id}`,
          }))))
        .catch(() => {});
    }, 200);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  const term = q.trim().toLowerCase();
  const sections: Hit[] = term
    ? sectionsFor(role).filter((s) => `${s.label} ${s.hint}`.toLowerCase().includes(term)).map((s) => ({ label: s.label, sub: s.hint, href: adminHref(s.id) }))
    : [];
  const hits = [...sections, ...people];
  const go = (h: Hit) => { setQ(""); setOpen(false); input.current?.blur(); router.push(h.href); };

  return (
    <div className="relative">
      <label htmlFor={`${list}-q`} className="sr-only">Jump to a section or an account</label>
      <input
        ref={input} id={`${list}-q`} value={q} placeholder="Jump to… user or section" autoComplete="off"
        role="combobox" aria-expanded={open && hits.length > 0} aria-controls={list} aria-autocomplete="list"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && hits[active]) { e.preventDefault(); go(hits[active]); }
          else if (e.key === "Escape") { setQ(""); input.current?.blur(); }
        }}
        className="w-full bg-pit border border-rim rounded-md pl-8 pr-8 py-2 text-[12.5px] text-bright placeholder:text-dim focus:outline-none focus:border-info/60"
      />
      <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-dim">⌕</span>
      <kbd aria-hidden className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-rim px-1.5 font-term text-[10px] text-dim">/</kbd>
      {open && term.length > 0 && (
        <ul id={list} role="listbox" className="absolute z-40 left-0 right-0 mt-1 rounded-lg border border-rim bg-shaft shadow-[0_12px_32px_rgb(0_0_0/0.4)] py-1 max-h-80 overflow-auto">
          {hits.length === 0 && <li className="px-3 py-2 text-[12px] text-ghost">{term.length < 2 ? "Keep typing…" : "Nothing matches."}</li>}
          {hits.map((h, i) => (
            <li key={h.href} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); go(h); }} onMouseEnter={() => setActive(i)}
                className={`px-3 py-1.5 cursor-pointer ${i === active ? "bg-pit" : ""}`}>
              <div className="text-[12.5px] text-bright font-mono">{h.label}</div>
              <div className="text-[10.5px] text-dim">{h.sub}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminShell({ role, username, children }: { role: string; username: string; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const sections = sectionsFor(role);
  const seg = path.split("/")[2] ?? "";
  const current: AdminSectionId | null = path === "/admin" ? "overview" : isAdminSection(seg) ? seg : null;

  // Old links were /admin#users; send them to the section's own page.
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (path === "/admin" && h && isAdminSection(h)) router.replace(adminHref(h));
  }, [path, router]);

  return (
    <div className="min-h-screen bg-void text-bright">
      <header className="sticky top-0 z-30 h-14 border-b border-rim bg-void/85 backdrop-blur">
        <div className="h-full max-w-[1400px] mx-auto px-4 sm:px-6 flex items-center gap-4">
          <Link href="/admin" className="flex items-center gap-2 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- 20px static logo */}
            <img src="/bitflow_logo_64.png" alt="" width={20} height={20} className="w-5 h-5" />
            <span className="font-semibold text-[14px]">BitFlow</span>
            <span className={`rounded px-1.5 py-0.5 font-term text-[10px] uppercase tracking-[0.14em] ${role === "ADMIN" ? "bg-info/15 text-info" : "bg-warn/15 text-warn"}`}>
              {role === "ADMIN" ? "Admin" : "Moderator"}
            </span>
          </Link>
          <div className="flex-1 max-w-md ml-auto lg:ml-6"><JumpBox role={role} /></div>
          <div className="hidden sm:flex items-center gap-3 shrink-0 text-[12px]">
            <span className="text-ghost">@{username}</span>
            <Link href="/dashboard" className="rounded-md border border-rim px-2.5 py-1 text-ghost hover:text-bright hover:border-ghost">Exit</Link>
          </div>
        </div>
      </header>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] gap-x-8 gap-y-4">
        <nav aria-label="Console sections" className="lg:sticky lg:top-20 lg:self-start">
          <div className="flex lg:flex-col gap-1 lg:gap-5 overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0 pb-1">
            {ADMIN_GROUPS.map((g) => {
              const items = sections.filter((s) => s.group === g);
              if (!items.length) return null;
              return (
                <div key={g} className="flex lg:block gap-1 shrink-0">
                  <div className="hidden lg:block px-3 pb-1.5 font-term text-[10px] uppercase tracking-[0.18em] text-dim">{g}</div>
                  <ul className="flex lg:flex-col gap-1">
                    {items.map((s) => {
                      const on = current === s.id || (s.id === "users" && path.startsWith("/admin/users/"));
                      return (
                        <li key={s.id} className="shrink-0">
                          <Link href={adminHref(s.id)} aria-current={on ? "page" : undefined}
                                className={`block rounded-md px-3 py-1.5 text-[13px] whitespace-nowrap transition-colors ${on ? "bg-pit text-bright ring-1 ring-rim" : "text-ghost hover:text-bright hover:bg-pit/60"}`}>
                            {s.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </nav>
        <main className="min-w-0 pb-24">{children}</main>
      </div>
    </div>
  );
}

/** A section's title row: name, one-line purpose and optional actions on the right. */
export function SectionHead({ title, intro, actions }: { title: string; intro?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-rim pb-4">
      <div>
        <h1 className="font-serif text-[26px] leading-tight text-bright">{title}</h1>
        {intro && <p className="mt-1 text-[13px] text-ghost">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
