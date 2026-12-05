"use client";
/**
 * components/AvatarEditor.tsx — paint your 12×12 pixel avatar (lib/avatar.ts): pick an ink, drag over the
 * grid, mirror for symmetry, change the four colours, start from a random sprite, or go back to the default.
 * Saves through PATCH /api/profile { avatar }.
 */
import { useState } from "react";
import Avatar from "@/components/Avatar";
import { CELLS, PRESETS, SIZE, decodeAvatar, defaultAvatar, encodeAvatar, type Avatar as AvatarData } from "@/lib/avatar";

export default function AvatarEditor({ username, initial, onSaved }: { username: string; initial: string | null; onSaved?: (v: string | null) => void }) {
  const [a, setA] = useState<AvatarData>(() => decodeAvatar(initial) ?? defaultAvatar(username));
  const [ink, setInk] = useState(1);
  const [mirror, setMirror] = useState(true);
  const [painting, setPainting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const paint = (i: number) => setA((cur) => {
    const cells = cur.cells.slice();
    cells[i] = ink;
    if (mirror) { const r = Math.floor(i / SIZE), c = i % SIZE; cells[r * SIZE + SIZE - 1 - c] = ink; }
    return { ...cur, cells };
  });
  const setColour = (k: number, c: string) => setA((cur) => { const p = [...cur.palette] as AvatarData["palette"]; p[k] = c.toLowerCase(); return { ...cur, palette: p }; });

  const save = async (value: string | null) => {
    setStatus("Saving…");
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ avatar: value }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setStatus(json.error ?? "Couldn't save."); return; }
    setStatus("Saved");
    onSaved?.(value);
  };

  const encoded = encodeAvatar(a);
  return (
    <div className="flex flex-col sm:flex-row gap-5" onPointerUp={() => setPainting(false)} onPointerLeave={() => setPainting(false)}>
      <div role="grid" aria-label="Avatar pixels" className="grid select-none touch-none shrink-0 border border-rim rounded"
           style={{ gridTemplateColumns: `repeat(${SIZE}, 18px)`, background: a.palette[0] }}>
        {Array.from({ length: CELLS }, (_, i) => (
          <button key={i} type="button" aria-label={`Pixel ${Math.floor(i / SIZE) + 1},${(i % SIZE) + 1}`}
                  onPointerDown={(e) => { e.preventDefault(); e.currentTarget.releasePointerCapture(e.pointerId); setPainting(true); paint(i); }}
                  onPointerEnter={() => painting && paint(i)}
                  className="w-[18px] h-[18px] outline outline-1 outline-white/5"
                  style={{ background: a.cells[i] ? a.palette[a.cells[i]] : "transparent" }} />
        ))}
      </div>
      <div className="space-y-3 text-[11px] min-w-0">
        <div className="flex items-center gap-3">
          <Avatar value={encoded} seed={username} size={56} label="Preview" />
          <Avatar value={encoded} seed={username} size={24} />
        </div>
        <div>
          <div className="text-ghost uppercase tracking-wider text-[10px] mb-1">Ink (click a swatch, then paint)</div>
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((k) => (
              <label key={k} className={`flex flex-col items-center gap-1 p-1 rounded border cursor-pointer ${ink === k ? "border-phosphor" : "border-rim"}`}>
                <input type="radio" name="ink" className="sr-only" checked={ink === k} onChange={() => setInk(k)} />
                <input type="color" value={a.palette[k]} onClick={() => setInk(k)} onChange={(e) => setColour(k, e.target.value)} aria-label={k ? `Colour ${k}` : "Background"}
                       className="w-8 h-6 bg-transparent border-0 p-0 cursor-pointer" />
                <span className="text-dim text-[9px]">{k ? `ink ${k}` : "erase"}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p, i) => (
            <button key={i} type="button" onClick={() => setA((cur) => ({ ...cur, palette: p }))} aria-label={`Palette ${i + 1}`}
                    className="flex rounded overflow-hidden border border-rim hover:border-phosphor">
              {p.map((c) => <span key={c} className="w-3 h-5" style={{ background: c }} />)}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-ghost"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Mirror left and right</label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setA(defaultAvatar(`${username}:${Math.random()}`))} className="px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright">Random</button>
          <button type="button" onClick={() => setA((cur) => ({ ...cur, cells: new Array(CELLS).fill(0) }))} className="px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright">Clear</button>
          <button type="button" onClick={() => { setA(defaultAvatar(username)); save(null); }} className="px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright">Use default</button>
          <button type="button" onClick={() => save(encoded)} className="px-3 py-1 rounded bg-phosphor text-void font-semibold">Save avatar</button>
        </div>
        {status && <p role="status" className="text-ghost">{status}</p>}
      </div>
    </div>
  );
}
