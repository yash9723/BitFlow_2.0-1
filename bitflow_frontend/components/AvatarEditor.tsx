"use client";
/**
 * components/AvatarEditor.tsx — paint your 12×12 pixel avatar (lib/avatar.ts) with the shared PixelEditor tools:
 * pen or fill, mirror, undo/redo, four colours, a gallery of starter sprites, and an optional second frame that makes
 * the avatar blink on your profile header (lists and emails show frame 1). Saves through PATCH /api/profile { avatar }.
 */
import { useState } from "react";
import Avatar from "@/components/Avatar";
import { PixelGrid, PixelTools, applyTool, useUndo, type Tool } from "@/components/PixelEditor";
import { CELLS, SIZE, decodeAvatar, defaultAvatar, encodeAvatar, type Avatar as AvatarData } from "@/lib/avatar";

const STARTERS = ["chip", "probe", "flop", "latch", "mux", "gate", "via", "fuse"];

export default function AvatarEditor({ username, initial, onSaved }: { username: string; initial: string | null; onSaved?: (v: string | null) => void }) {
  const h = useUndo<AvatarData>(() => decodeAvatar(initial) ?? defaultAvatar(username));
  const a = h.value;
  const [frame, setFrame] = useState<0 | 1>(0);
  const [ink, setInk] = useState(1);
  const [tool, setTool] = useState<Tool>("pen");
  const [mirror, setMirror] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const editing = frame === 1 && a.frame2 ? a.frame2 : a.cells;

  const paint = (i: number) => h.set((cur) => {
    const next = applyTool(frame === 1 && cur.frame2 ? cur.frame2 : cur.cells, SIZE, SIZE, i, ink, tool, mirror);
    return frame === 1 && cur.frame2 ? { ...cur, frame2: next } : { ...cur, cells: next };
  });
  const setColour = (k: number, c: string) => h.set((cur) => { const p = [...cur.palette] as AvatarData["palette"]; p[k] = c.toLowerCase(); return { ...cur, palette: p }; });
  const twoFrames = (on: boolean) => { h.replace(on ? { ...a, frame2: a.cells.slice() } : { palette: a.palette, cells: a.cells }); setFrame(on ? 1 : 0); };

  const save = async (value: string | null) => {
    setStatus("Saving…");
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ avatar: value }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setStatus(json.error ?? "Couldn't save."); return; }
    setStatus("Saved");
    onSaved?.(value);
  };

  const encoded = encodeAvatar(a);
  const btn = "px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright";
  return (
    <div className="space-y-4" onKeyDown={h.onKeyDown}>
      <div className="flex flex-col sm:flex-row gap-5">
        <div className="space-y-2 shrink-0">
          <PixelGrid w={SIZE} h={SIZE} cells={editing} palette={a.palette} cell={18} label={a.frame2 ? `Avatar pixels, frame ${frame + 1}` : "Avatar pixels"}
                     onStroke={h.begin} onPaint={paint} />
          {a.frame2 && (
            <div role="tablist" aria-label="Frame" className="flex gap-1 text-[10px] font-term uppercase">
              {([0, 1] as const).map((f) => (
                <button key={f} type="button" role="tab" aria-selected={frame === f} onClick={() => setFrame(f)}
                        className={`px-2 py-0.5 rounded border ${frame === f ? "border-phosphor/50 text-phosphor bg-phosphor/10" : "border-rim text-ghost"}`}>Frame {f + 1}</button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-3 text-[11px] min-w-0">
          <div className="flex items-center gap-3">
            <Avatar value={encoded} seed={username} size={56} label="Preview" animate />
            <Avatar value={encoded} seed={username} size={24} />
            <label className="flex items-center gap-2 text-ghost">
              <input type="checkbox" checked={!!a.frame2} onChange={(e) => twoFrames(e.target.checked)} /> Second frame (blinks on your profile)
            </label>
          </div>
          <PixelTools name="avatar" palette={a.palette} ink={ink} setInk={setInk} setColour={setColour} setPalette={(p) => h.replace({ ...a, palette: p })}
                      tool={tool} setTool={setTool} mirror={mirror} setMirror={setMirror}
                      undo={h.undo} redo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} />
        </div>
      </div>
      <div>
        <div className="text-ghost uppercase tracking-wider text-[10px] mb-1">Start from</div>
        <div className="flex flex-wrap gap-1.5">
          {STARTERS.map((s) => (
            <button key={s} type="button" onClick={() => { h.replace({ ...defaultAvatar(s), palette: a.palette }); setFrame(0); }} aria-label={`Starter sprite ${s}`}
                    className="rounded border border-rim hover:border-phosphor p-0.5">
              <Avatar value={encodeAvatar({ ...defaultAvatar(s), palette: a.palette })} seed={s} size={28} />
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-[11px]">
        <button type="button" onClick={() => { h.replace(defaultAvatar(`${username}:${Math.random()}`)); setFrame(0); }} className={btn}>Random</button>
        <button type="button" onClick={() => h.replace({ ...a, cells: frame === 0 ? new Array(CELLS).fill(0) : a.cells, frame2: frame === 1 && a.frame2 ? new Array(CELLS).fill(0) : a.frame2 })} className={btn}>Clear</button>
        <button type="button" onClick={() => { h.replace(defaultAvatar(username)); setFrame(0); save(null); }} className={btn}>Use default</button>
        <button type="button" onClick={() => save(encoded)} className="px-3 py-1 rounded bg-phosphor text-void font-semibold">Save avatar</button>
        {status && <p role="status" className="text-ghost self-center">{status}</p>}
      </div>
    </div>
  );
}
