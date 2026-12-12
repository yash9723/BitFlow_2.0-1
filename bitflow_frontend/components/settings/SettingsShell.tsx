"use client";
/**
 * components/settings/SettingsShell.tsx — the frame of /settings (app/settings/layout.tsx): the page title, the
 * numbered section list (a row of chips on phones), "Find a setting" (lib/settings-index.ts), View profile and
 * Sign out. It loads the signed-in learner's profile once (GET /api/profile) and shares it with the sections, which
 * write their saved changes back so the live preview and other sections stay current.
 */
import { createContext, useCallback, useContext, useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import UserFace from "@/components/UserFace";
import { useAuth } from "@/hooks/useAuth";
import type { ProfileData } from "@/lib/profile";
import { SETTINGS_SECTIONS, findSettings, settingHref, type SettingEntry } from "@/lib/settings-index";
import { flashTarget } from "./ui";

const Ctx = createContext<{ data: ProfileData | null; update: (f: (d: ProfileData) => ProfileData) => void }>({ data: null, update: () => {} });
export const useSettingsData = () => useContext(Ctx);

/** Flash an anchor once its section has rendered (sections that wait for data render a moment later). */
function flashSoon(id: string) {
  let n = 0;
  const tryIt = () => { if (!flashTarget(id) && ++n < 12) setTimeout(tryIt, 150); };
  setTimeout(tryIt, 60);
}

function FindSetting() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useId();
  const hits = findSettings(q);
  const go = (e: SettingEntry) => { setQ(""); router.push(settingHref(e)); flashSoon(e.anchor); };
  return (
    <div className="relative">
      <label htmlFor={`${list}-q`} className="sr-only">Find a setting</label>
      <input id={`${list}-q`} type="search" value={q} placeholder="Find a setting" autoComplete="off"
             role="combobox" aria-expanded={hits.length > 0} aria-controls={list} aria-activedescendant={hits.length ? `${list}-${active}` : undefined}
             onChange={(e) => { setQ(e.target.value); setActive(0); }}
             onKeyDown={(e) => {
               if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
               else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
               else if (e.key === "Enter" && hits[active]) { e.preventDefault(); go(hits[active]); }
               else if (e.key === "Escape") setQ("");
             }}
             className="w-full bg-pit border border-rim rounded-md pl-8 pr-3 py-2 text-[12.5px] text-bright placeholder:text-dim focus:outline-none focus:border-phosphor/60" />
      <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 font-term text-[12px] text-dim">/</span>
      {q && (
        <ul id={list} role="listbox" aria-label="Settings found"
            className="absolute z-40 left-0 right-0 mt-1 rounded-lg border border-rim bg-shaft shadow-[0_12px_32px_rgb(0_0_0/0.4)] py-1 max-h-72 overflow-auto">
          {hits.length === 0 && <li className="px-3 py-2 text-[12px] text-ghost">No setting matches.</li>}
          {hits.map((h, i) => (
            <li key={h.label} id={`${list}-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); go(h); }} onMouseEnter={() => setActive(i)}
                className={`px-3 py-1.5 cursor-pointer ${i === active ? "bg-pit" : ""}`}>
              <div className="text-[12.5px] text-bright">{h.label}</div>
              <div className="text-[10.5px] text-dim">{SETTINGS_SECTIONS.find((s) => s.id === h.section)?.label}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SettingsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = pathname.split("/")[2] ?? "profile";
  const { user, logout } = useAuth();
  const [data, setData] = useState<ProfileData | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const update = useCallback((f: (d: ProfileData) => ProfileData) => setData((d) => (d ? f(d) : d)), []);

  useEffect(() => {
    fetch("/api/profile").then((r) => r.json()).then((j) => { if (j?.user) setData(j); else setFailed(true); }).catch(() => setFailed(true));
  }, []);
  // A link straight to /settings/<section>#anchor lights that setting.
  useEffect(() => { const id = location.hash.slice(1); if (id) flashSoon(id); }, [pathname]);

  return (
    <Ctx.Provider value={{ data, update }}>
      <div className="min-h-screen bg-void text-bright">
        <SiteHeader />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-24">
          <header className="flex items-end justify-between gap-4 pb-6 mb-8 border-b border-rim">
            <div>
              <p className="font-term text-[10.5px] uppercase tracking-[0.18em] text-dim">Account</p>
              <h1 className="font-serif text-[34px] leading-tight text-bright">Settings</h1>
            </div>
            {user && (
              <Link href="/profile" className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-pit transition-colors">
                <UserFace photo={data?.identity.photo} avatar={data?.identity.avatar ?? user.avatar} seed={user.username} size={32} />
                <span className="hidden sm:block text-right">
                  <span className="block text-[12.5px] text-bright">{user.username}</span>
                  <span className="block text-[11px] text-ghost group-hover:text-phosphor">View profile →</span>
                </span>
              </Link>
            )}
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-x-12 gap-y-6">
            <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <FindSetting />
              <nav aria-label="Settings sections">
                <ol className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible -mx-4 px-4 lg:mx-0 lg:px-0 pb-1 lg:pb-0">
                  {SETTINGS_SECTIONS.map((s, i) => {
                    const on = s.id === current;
                    return (
                      <li key={s.id} className="shrink-0">
                        <Link href={`/settings/${s.id}`} aria-current={on ? "page" : undefined}
                              className={`flex items-baseline gap-3 rounded-md px-3 py-2 text-[13px] whitespace-nowrap transition-colors ${on ? "bg-pit text-bright ring-1 ring-rim" : "text-ghost hover:text-bright hover:bg-pit/60"}`}>
                          <span className={`font-term text-[11px] tabular-nums ${on ? "text-phosphor" : "text-dim"}`}>{String(i + 1).padStart(2, "0")}</span>
                          {s.label}
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </nav>
              <div className="hidden lg:block border-t border-rim pt-4">
                <button type="button" disabled={leaving} onClick={async () => { setLeaving(true); await logout(); }}
                        className="w-full text-left rounded-md px-3 py-2 text-[13px] text-ghost hover:text-danger hover:bg-danger/5 transition-colors disabled:opacity-50">
                  {leaving ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </aside>
            <div className="min-w-0">
              {failed && !data && (
                <p role="alert" className="mb-6 rounded-lg border border-danger/40 bg-danger/5 px-4 py-3 text-[12.5px] text-danger">
                  Couldn&apos;t load your profile settings. <button type="button" onClick={() => location.reload()} className="underline">Reload the page</button>
                </p>
              )}
              {children}
            </div>
          </div>
        </div>
      </div>
    </Ctx.Provider>
  );
}
