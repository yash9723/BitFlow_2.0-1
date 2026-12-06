"use client";
/**
 * components/LookEditor.tsx — how your public profile looks (lib/look.ts): a 48×12 pixel banner (painted with the
 * PixelEditor tools or started from a gallery), an accent colour, a one-line status and a README. A live preview of
 * the profile header sits on top. Saves through PATCH /api/profile { look }. Adults only (the caller hides it for under-18s).
 */
import { useState } from "react";
import ProfileBanner from "@/components/ProfileBanner";
import UserFace from "@/components/UserFace";
import Readme from "@/components/Readme";
import { PixelGrid, PixelTools, applyTool, useUndo, type Tool } from "@/components/PixelEditor";
import { ACCENTS, lookTextVars, BANNER_CELLS, BANNER_H, BANNER_W, MAX_README, MAX_STATUS, STARTER_BANNERS, encodeBanner, starterBanner, type Accent, type Banner, type Look } from "@/lib/look";

export default function LookEditor({ username, look, avatar, photo, onSaved }: {
  username: string; look: Look; avatar: string | null; photo: string | null; onSaved: (l: Look) => void;
}) {
  const h = useUndo<Banner>(() => look.banner ?? starterBanner("traces"));
  const [hasBanner, setHasBanner] = useState(!!look.banner);
  const [accent, setAccent] = useState<Accent>(look.accent);
  const [status, setStatus] = useState(look.status ?? "");
  const [readme, setReadme] = useState(look.readme ?? "");
  const [ink, setInk] = useState(1);
  const [tool, setTool] = useState<Tool>("pen");
  const [mirror, setMirror] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const b = h.value;

  const save = async () => {
    setMsg("Saving…");
    const body = { look: { banner: hasBanner ? encodeBanner(b) : null, accent, status: status || null, readme: readme || null } };
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(json.error ?? "Couldn't save."); return; }
    setMsg("Saved");
    onSaved({ banner: hasBanner ? b : null, accent, status: status.trim() || null, readme: readme.trim() || null });
  };

  const colour = ACCENTS[accent];
  return (
    <div className="space-y-5 text-[12px]" onKeyDown={h.onKeyDown}>
      {/* Live preview of the header */}
      <div className="rounded-lg border overflow-hidden bg-void" style={{ borderColor: `${colour}66` }} aria-label="Preview">
        {hasBanner ? <ProfileBanner banner={b} /> : <div className="aspect-[4/1] bg-pit" />}
        <div className="px-3 pb-3 -mt-5 flex items-end gap-3">
          <UserFace photo={photo} avatar={avatar} seed={username} size={44} className="ring-2 ring-void" />
          <div className="min-w-0 pb-0.5">
            <div className="font-serif text-bright truncate">{username}</div>
            {status.trim() && <div className="text-[11px] truncate text-[color:var(--look)] [[data-theme=light]_&]:text-[color:var(--look-l)]" style={lookTextVars(accent)}>{status.trim()}</div>}
          </div>
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-ghost mb-1">
          Banner
          <label className="flex items-center gap-1.5 normal-case tracking-normal text-[11px]">
            <input type="checkbox" checked={hasBanner} onChange={(e) => setHasBanner(e.target.checked)} /> Show a banner
          </label>
        </legend>
        {hasBanner && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_BANNERS.map((k) => (
                <button key={k} type="button" onClick={() => h.replace(starterBanner(k, b.palette))} aria-label={`Banner ${k}`}
                        className="w-20 rounded overflow-hidden border border-rim hover:border-phosphor">
                  {k === "blank" ? <div className="aspect-[4/1]" style={{ background: b.palette[0] }} /> : <ProfileBanner banner={starterBanner(k, b.palette)} />}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <div className="min-w-[336px]">
                <PixelGrid w={BANNER_W} h={BANNER_H} cells={b.cells} palette={b.palette} label="Banner pixels" cellName="Banner pixel"
                           onStroke={h.begin} onPaint={(i) => h.set((cur) => ({ ...cur, cells: applyTool(cur.cells, BANNER_W, BANNER_H, i, ink, tool, mirror) }))} />
              </div>
            </div>
            <PixelTools name="banner" palette={b.palette} ink={ink} setInk={setInk}
                        setColour={(k, c) => h.set((cur) => { const p = [...cur.palette] as Banner["palette"]; p[k] = c.toLowerCase(); return { ...cur, palette: p }; })}
                        setPalette={(p) => h.replace({ ...b, palette: p })}
                        tool={tool} setTool={setTool} mirror={mirror} setMirror={setMirror}
                        undo={h.undo} redo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} />
            <button type="button" onClick={() => h.replace({ ...b, cells: new Array(BANNER_CELLS).fill(0) })}
                    className="px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright text-[11px]">Clear banner</button>
          </>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-[10px] uppercase tracking-wider text-ghost mb-1">Accent</legend>
        <div role="radiogroup" aria-label="Accent colour" className="flex gap-2">
          {(Object.keys(ACCENTS) as Accent[]).map((a) => (
            <button key={a} type="button" role="radio" aria-checked={accent === a} aria-label={a} title={a} onClick={() => setAccent(a)}
                    className={`w-7 h-7 rounded-full border-2 ${accent === a ? "border-bright" : "border-transparent"}`} style={{ background: ACCENTS[a] }} />
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="text-[10px] uppercase tracking-wider text-ghost">Status</span>
        <input value={status} onChange={(e) => setStatus(e.target.value)} maxLength={MAX_STATUS} placeholder="🔧 building a RISC-V core"
               className="mt-1 w-full bg-void border border-rim rounded p-2 text-bright" />
        <span className="text-[10px] text-dim">{status.length}/{MAX_STATUS}</span>
      </label>

      <label className="block">
        <span className="text-[10px] uppercase tracking-wider text-ghost">README (markdown: ## headings, **bold**, `code`, lists, [links](https://…))</span>
        <textarea value={readme} onChange={(e) => setReadme(e.target.value)} maxLength={MAX_README} rows={6}
                  placeholder={"## About me\nI build FIFOs and debug CDC bugs.\n- Currently: a RISC-V core"}
                  className="mt-1 w-full bg-void border border-rim rounded p-2 text-bright font-mono text-[11px]" />
        <span className="text-[10px] text-dim">{readme.length.toLocaleString("en-US")}/{MAX_README.toLocaleString("en-US")}</span>
      </label>
      {readme.trim() && (
        <div className="rounded border border-rim p-3 bg-void"><Readme md={readme} /></div>
      )}

      <div className="flex items-center gap-3">
        <button type="button" onClick={save} className="px-3 py-1.5 rounded bg-phosphor text-void font-semibold text-[11px]">Save look</button>
        {msg && <span role="status" className="text-ghost text-[11px]">{msg}</span>}
      </div>
    </div>
  );
}
