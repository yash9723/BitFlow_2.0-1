"use client";
/**
 * components/settings/sections.tsx — the seven /settings sections (lib/settings-index.ts). Each is a title, an intro
 * and groups of rows (components/settings/ui.tsx). Profile edits bio, links and pins behind a save bar, with a live
 * preview of the profile header; everything else applies at once, as before.
 */
import { useState } from "react";
import Link from "next/link";
import AvatarEditor from "@/components/AvatarEditor";
import PhotoCropper from "@/components/PhotoCropper";
import LookEditor from "@/components/LookEditor";
import AppearanceSettings from "@/components/AppearanceSettings";
import EditorSettings from "@/components/EditorSettings";
import EmailSettings from "@/components/EmailSettings";
import { LeagueSetting, PushSetting } from "./EngageSettings";
import AccountSecurity from "@/components/AccountSecurity";
import AccountData from "@/components/AccountData";
import LogicToggle from "@/components/signal/LogicToggle";
import PixelLoader from "@/components/pixel/PixelLoader";
import ProfileHeader from "@/components/profile/ProfileHeader";
import { useAuth } from "@/hooks/useAuth";
import { usePrefs } from "@/hooks/usePrefs";
import { fira, mono } from "@/lib/fonts";
import { MAX_BIO, MAX_LINKS, MAX_PINNED } from "@/lib/identity";
import type { Prefs } from "@/lib/prefs";
import type { ProfileData } from "@/lib/profile";
import { SETTINGS_SECTIONS, type SettingsSectionId } from "@/lib/settings-index";
import { useSettingsData } from "./SettingsShell";
import { SaveBar, SettingBlock, SettingRow, SettingsGroup, buttonClass, fieldClass } from "./ui";

function Head({ id }: { id: SettingsSectionId }) {
  const s = SETTINGS_SECTIONS.find((x) => x.id === id)!;
  return (
    <div className="mb-6">
      <h2 className="font-serif text-[26px] leading-tight text-bright">{s.label}</h2>
      <p className="mt-1 text-[13px] text-ghost">{s.intro}</p>
    </div>
  );
}

const Loading = () => <div className="py-16 flex justify-center"><PixelLoader size="md" label="Loading…" /></div>;

/* ── Profile ────────────────────────────────────────────────────────────────── */

const pad = (l: string[]) => [...l, ...Array(MAX_LINKS).fill("")].slice(0, MAX_LINKS);
const KIND: Record<string, string> = { ip: "IP block", repo: "repo", design: "design" };

function ProfileForm({ data, minor }: { data: ProfileData; minor: boolean }) {
  const { update } = useSettingsData();
  const id = data.identity;
  const [base, setBase] = useState(() => ({ bio: id.bio ?? "", links: pad(id.links), pinned: id.pinned.map((w) => w.ref) }));
  const [form, setForm] = useState(base);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(base);
  const cleanLinks = form.links.map((l) => l.trim()).filter(Boolean);

  const togglePin = (ref: string) => setForm((f) => ({ ...f, pinned: f.pinned.includes(ref) ? f.pinned.filter((r) => r !== ref) : f.pinned.length < MAX_PINNED ? [...f.pinned, ref] : f.pinned }));
  const save = async () => {
    setSaving(true); setStatus(null);
    let res: Response, json: { error?: string };
    try {
      res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bio: form.bio, links: form.links, pinned: form.pinned }) });
      json = await res.json().catch(() => ({}));
    } catch { setStatus("Couldn't reach BitFlow. Check your connection and try again."); return; }
    finally { setSaving(false); }
    if (!res.ok) { setStatus(json.error ?? "Couldn't save."); return; }
    setBase(form); setStatus("Saved");
    update((d) => ({ ...d, identity: { ...d.identity, bio: form.bio.trim() || null, links: cleanLinks,
      pinned: form.pinned.map((r) => d.identity.work.find((w) => w.ref === r)).filter((w): w is ProfileData["identity"]["work"][number] => !!w) } }));
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-8 items-start">
      <div className="space-y-6 min-w-0">
        <Head id="profile" />
        <SettingsGroup id="face" title="Face"
                       description={minor ? "Only you see this drawing: everyone else sees you as a student with a default avatar." : "A 12×12 pixel avatar, with an optional second frame. Adults can add a photo that shows instead."}>
          <SettingBlock><AvatarEditor username={data.user.username} initial={id.avatar} onSaved={(v) => update((d) => ({ ...d, identity: { ...d.identity, avatar: v } }))} /></SettingBlock>
          {!minor && (
            <SettingRow stack label="Profile photo" hint="Optional. Shows instead of your pixel avatar on your public profile, in search and on hover cards.">
              <PhotoCropper photo={id.photo} onChange={(v) => update((d) => ({ ...d, identity: { ...d.identity, photo: v } }))} />
            </SettingRow>
          )}
        </SettingsGroup>

        {!minor && (
          <SettingsGroup id="look" title="Look" description="A banner, an accent colour, a one-line status and a README. Shown while your profile is public.">
            <SettingBlock><LookEditor username={data.user.username} look={id.look} avatar={id.avatar} photo={id.photo} onSaved={(l) => update((d) => ({ ...d, identity: { ...d.identity, look: l } }))} /></SettingBlock>
          </SettingsGroup>
        )}

        {minor ? (
          <p className="text-[12px] text-ghost">A bio, links and pinned work are for public profiles, from 18.</p>
        ) : (
          <SettingsGroup id="about" title="About" description="A line about you, your links, and the work you pin to the top of your profile.">
            <SettingRow stack label="Bio" hint={`${form.bio.length}/${MAX_BIO}`}>
              <textarea aria-label="Bio" value={form.bio} maxLength={MAX_BIO} rows={2} placeholder="RTL designer, learning timing closure."
                        onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} className={`${fieldClass} resize-y`} />
            </SettingRow>
            <SettingRow stack label="Links" hint="https only. They show as chips under your bio.">
              <div className="grid sm:grid-cols-2 gap-2">
                {form.links.map((l, i) => (
                  <input key={i} type="url" value={l} aria-label={`Link ${i + 1}`}
                         placeholder={i === 0 ? "https://github.com/you" : i === 1 ? "https://linkedin.com/in/you" : "https://"}
                         onChange={(e) => setForm((f) => ({ ...f, links: f.links.map((x, j) => (j === i ? e.target.value : x)) }))}
                         className={`${fieldClass} font-mono text-[11.5px]`} />
                ))}
              </div>
            </SettingRow>
            <SettingRow stack label={`Pinned (up to ${MAX_PINNED})`} hint={id.work.length ? `${form.pinned.length} of ${MAX_PINNED} pinned. Until you pin some, your latest work shows.` : undefined}>
              {id.work.length ? (
                <ul className="grid sm:grid-cols-2 gap-1.5">
                  {id.work.map((w) => {
                    const on = form.pinned.includes(w.ref);
                    return (
                      <li key={w.ref}>
                        <label className={`flex items-center gap-2.5 rounded-md border px-3 py-2 cursor-pointer transition-colors ${on ? "border-phosphor/50 bg-phosphor/[0.06]" : "border-rim hover:border-ghost"}`}>
                          <input type="checkbox" checked={on} onChange={() => togglePin(w.ref)} className="accent-phosphor" />
                          <span className="font-mono text-[12px] text-bright truncate">{w.title}</span>
                          <span className="ml-auto text-dim text-[10.5px] shrink-0">{KIND[w.kind] ?? "design"}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-ghost text-[12px]">Your public designs, repos and IP blocks appear here to pin.</p>}
            </SettingRow>
            {status && <SettingBlock><p role="status" className={`text-[12px] ${status === "Saved" ? "text-phosphor" : "text-danger"}`}>{status}</p></SettingBlock>}
          </SettingsGroup>
        )}
        <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => { setForm(base); setStatus(null); }} saveLabel="Save profile" />
      </div>

      <aside aria-label="Preview" className="hidden xl:block sticky top-24 space-y-2.5">
        <div className="font-term text-[10px] uppercase tracking-[0.18em] text-dim">Preview</div>
        <ProfileHeader compact data={data} avatar={id.avatar} photo={id.photo} look={id.look} bio={form.bio.trim() || null} links={cleanLinks} />
        <p className="text-[11.5px] text-dim">
          {data.publicProfile
            ? <>Live at <Link href={`/u/${encodeURIComponent(data.user.username)}`} className="text-info hover:underline">/u/{data.user.username}</Link></>
            : <>Only you can see your profile. <Link href="/settings/privacy" className="text-info hover:underline">Make it public</Link></>}
        </p>
      </aside>
    </div>
  );
}

function ProfileSection() {
  const { data } = useSettingsData();
  const { user } = useAuth();
  return data ? <ProfileForm data={data} minor={!!user?.minor} /> : <Loading />;
}

/* ── Appearance ─────────────────────────────────────────────────────────────── */

function AppearanceSection() {
  return (
    <div className="space-y-6">
      <Head id="appearance" />
      <AppearanceSettings />
      <SettingsGroup id="dashboard" title="Dashboard">
        <SettingRow label="Layout" hint="Reorder or hide the sections of your dashboard. Use Edit layout at the top of the dashboard.">
          <Link href="/dashboard" className={`${buttonClass} border-rim text-pale hover:text-bright hover:border-ghost`}>Open dashboard →</Link>
        </SettingRow>
      </SettingsGroup>
    </div>
  );
}

/* ── Editor ─────────────────────────────────────────────────────────────────── */

// A picture of the editor in each of its themes (the Monaco themes in components/Editor.tsx).
const PALETTE: Record<Prefs["theme"], { bg: string; fg: string; kw: string; cm: string; num: string; gut: string }> = {
  "phosphor-dark": { bg: "#0d0e11", fg: "#e8eaf6", kw: "#00e87a", cm: "#80839d", num: "#ff9f4d", gut: "#4a4d60" },
  "phosphor-amber": { bg: "#100d08", fg: "#f3e9d6", kw: "#ffb84d", cm: "#8a7f6a", num: "#ff9f4d", gut: "#5a5040" },
  light: { bg: "#fbfbf8", fg: "#1d1f28", kw: "#00733c", cm: "#6b6f80", num: "#b34700", gut: "#a0a3b0" },
  "high-contrast": { bg: "#000000", fg: "#ffffff", kw: "#3dff9a", cm: "#c0c4dc", num: "#ffb070", gut: "#8a8a8a" },
};
const FAMILY: Record<Prefs["font"], string> = {
  jetbrains: `${mono.style.fontFamily}, monospace`,
  fira: `${fira.style.fontFamily}, ${mono.style.fontFamily}, monospace`,
  system: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

function EditorPreview() {
  const [p] = usePrefs();
  const c = PALETTE[p.theme] ?? PALETTE["phosphor-dark"];
  const T = "\t";
  const K = (s: string) => <span style={{ color: c.kw, fontWeight: 600 }}>{s}</span>;
  const N = (s: string) => <span style={{ color: c.num }}>{s}</span>;
  const lines: React.ReactNode[] = [
    <>{K("module")} counter #({K("parameter")} W = {N("8")}) (</>,
    <>{T}{K("input")}  {K("logic")} clk, rst,</>,
    <>{T}{K("output")} {K("logic")} [W-{N("1")}:{N("0")}] q</>,
    <>);</>,
    <>{T}<span style={{ color: c.cm, fontStyle: "italic" }}>{"// count up; hold when q != max"}</span></>,
    <>{T}{K("always_ff")} @({K("posedge")} clk)</>,
    <>{T}{T}{K("if")} (rst) q {"<="} {N("'0")};</>,
    <>{T}{T}{K("else if")} (q != {"{"}W{"{"}{N("1'b1")}{"}}"}) q {"<="} q + {N("1")};</>,
    <>{K("endmodule")}</>,
  ];
  const cursor = 6;
  const num = (i: number) => p.lineNumbers === "relative" ? (i === cursor ? i + 1 : Math.abs(i - cursor)) : i + 1;
  return (
    <div aria-label="Editor preview" role="img" className="rounded-lg overflow-hidden ring-1 ring-rim">
      <pre className="m-0 py-3 overflow-x-auto leading-[1.6]"
           style={{ background: c.bg, color: c.fg, fontFamily: FAMILY[p.font], fontSize: p.fontSize, tabSize: p.tabSize, fontVariantLigatures: p.ligatures ? "normal" : "none" }}>
        {lines.map((l, i) => (
          <div key={i} className="flex" style={i === cursor ? { background: `${c.fg}0d` } : undefined}>
            {p.lineNumbers !== "off" && <span className="select-none text-right pr-4 pl-3 shrink-0" style={{ color: c.gut, width: "3.2em" }}>{num(i)}</span>}
            <span className={p.lineNumbers === "off" ? "pl-4" : ""}>{l}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}

function EditorSection() {
  return (
    <div className="space-y-6">
      <Head id="editor" />
      <SettingsGroup id="editor" title="Code editor and Sandbox" description="Shared by the problems, the Arena and the Sandbox. The gear in the Sandbox toolbar opens the same settings.">
        <SettingBlock><EditorPreview /></SettingBlock>
        <SettingBlock><EditorSettings anchors /></SettingBlock>
      </SettingsGroup>
    </div>
  );
}

/* ── Privacy ────────────────────────────────────────────────────────────────── */

const WHO: [string, string][] = [
  ["Stats, activity, badges and certificates", "Your numbers, heatmap, solves and claimed certificates"],
  ["Bio, links and pinned work", "What you wrote in Settings → Profile"],
  ["Photo, banner, status and README", "Your profile look (adults)"],
  ["Followers and following", "The lists and who is in them"],
];

function PrivacyForm({ data }: { data: ProfileData }) {
  const { update } = useSettingsData();
  const [on, setOn] = useState(data.publicProfile);
  const [indexable, setIndexable] = useState(data.indexable);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = typeof window !== "undefined" ? `${window.location.origin}/u/${encodeURIComponent(data.user.username)}` : `/u/${data.user.username}`;

  const toggle = async (body: { publicProfile: boolean } | { indexable: boolean }) => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) { setError((await res.json().catch(() => ({}))).error ?? "Couldn't save that change."); return; }
      if ("publicProfile" in body) { setOn(body.publicProfile); update((d) => ({ ...d, publicProfile: body.publicProfile })); }
      else { setIndexable(body.indexable); update((d) => ({ ...d, indexable: body.indexable })); }
    } catch { setError("Couldn't reach BitFlow. Check your connection and try again."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <SettingsGroup id="visibility" title="Visibility">
        <SettingRow label="Public profile" hint={on ? "Anyone with the link can see your profile." : "Only you can see your profile. Others get a \"not found\" page."}>
          <LogicToggle on={on} onChange={() => toggle({ publicProfile: !on })} label="Public profile" disabled={busy} />
        </SettingRow>
        {on && (
          <SettingRow label="Search engines" hint="Let Google, Bing and others list your profile and repos.">
            <LogicToggle on={indexable} onChange={() => toggle({ indexable: !indexable })} label="Search engines" disabled={busy} />
          </SettingRow>
        )}
        {on && (
          <SettingRow label="Your profile link">
            <div className="flex items-center gap-2">
              <Link href={`/u/${encodeURIComponent(data.user.username)}`} className="font-mono text-[12px] text-phosphor hover:underline truncate max-w-[16rem]">{url.replace(/^https?:\/\//, "")}</Link>
              <button type="button" onClick={() => { navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                      className={`${buttonClass} border-rim text-ghost hover:text-bright`}>{copied ? "Copied" : "Copy"}</button>
            </div>
          </SettingRow>
        )}
        {error && <SettingBlock><p role="alert" className="text-[12px] text-danger">{error}</p></SettingBlock>}
      </SettingsGroup>

      <SettingsGroup id="who" title="Who sees what" description="Your profile page shows these. You can always see all of it, and Settings is only ever yours.">
        <SettingBlock>
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-left font-term text-[10px] uppercase tracking-[0.14em] text-dim">
                <th scope="col" className="pb-2 font-normal">On your profile</th>
                <th scope="col" className={`pb-2 font-normal w-28 ${on ? "text-phosphor" : ""}`}>Public</th>
                <th scope="col" className={`pb-2 font-normal w-28 ${!on ? "text-phosphor" : ""}`}>Private</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rim/60">
              {WHO.map(([what, detail]) => (
                <tr key={what}>
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal"><div className="text-bright">{what}</div><div className="text-[11px] text-dim">{detail}</div></th>
                  <td className={`py-2.5 ${on ? "text-bright" : "text-dim"}`}>Everyone</td>
                  <td className={`py-2.5 ${!on ? "text-bright" : "text-dim"}`}>Only you</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SettingBlock>
      </SettingsGroup>
    </>
  );
}

function PrivacySection() {
  const { data } = useSettingsData();
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <Head id="privacy" />
      {!data ? <Loading /> : user?.minor ? (
        <SettingsGroup id="visibility" title="Visibility">
          <SettingBlock>
            <p className="text-[12.5px] text-ghost">Profiles become public from 18. Until then only you can see yours, and others see you as a student with a default avatar.</p>
          </SettingBlock>
        </SettingsGroup>
      ) : <PrivacyForm data={data} />}
      {data && <LeagueSetting />}
    </div>
  );
}

/* ── The rest ───────────────────────────────────────────────────────────────── */

const Simple = ({ id, children }: { id: SettingsSectionId; children: React.ReactNode }) => <div className="space-y-6"><Head id={id} />{children}</div>;

export default function SettingsSectionView({ section }: { section: SettingsSectionId }) {
  return (
    <div className={section === "profile" ? "" : "max-w-3xl"}>
      {section === "profile" && <ProfileSection />}
      {section === "appearance" && <AppearanceSection />}
      {section === "editor" && <EditorSection />}
      {section === "notifications" && <Simple id="notifications"><EmailSettings /><PushSetting /></Simple>}
      {section === "privacy" && <PrivacySection />}
      {section === "account" && <Simple id="account"><AccountSecurity /></Simple>}
      {section === "data" && <Simple id="data"><AccountData /></Simple>}
    </div>
  );
}
