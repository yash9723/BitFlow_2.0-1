"use client";
/**
 * components/EditorSettings.tsx — the editor and Sandbox preferences (lib/prefs.ts, hooks/usePrefs.ts). Used in
 * the Sandbox (the gear in the toolbar, with layout presets) and in /settings/editor. Every change applies at once.
 */
import { CURSORS, DEFAULT_PREFS, FONTS, FONT_SIZE, LINE_NUMBERS, TAB_SIZES, THEMES, WAVE_COLORS, WAVE_HEX, type Prefs } from "@/lib/prefs";
import { usePrefs } from "@/hooks/usePrefs";

const THEME_LABEL: Record<Prefs["theme"], string> = { "phosphor-dark": "Phosphor (dark)", "phosphor-amber": "Amber (dark)", light: "Light", "high-contrast": "High contrast" };
const FONT_LABEL: Record<Prefs["font"], string> = { jetbrains: "JetBrains Mono", fira: "Fira Code", system: "System monospace" };
const LINES_LABEL: Record<Prefs["lineNumbers"], string> = { on: "On", relative: "Relative", off: "Off" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export interface LayoutPreset { label: string; apply: () => void }

const row = "flex items-center justify-between gap-3 py-1.5";
const label = "text-[12px] text-pale";
const select = "bg-void border border-rim rounded px-2 py-1 text-[12px] text-bright focus:outline-none focus:border-phosphor/60";

function Toggle({ on, onChange, name }: { on: boolean; onChange: (v: boolean) => void; name: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={() => onChange(!on)}
            className={`w-9 h-5 rounded-full border transition-colors ${on ? "bg-phosphor/30 border-phosphor/60" : "bg-void border-rim"}`}>
      <span className={`block w-3.5 h-3.5 rounded-full transition-transform ${on ? "translate-x-[18px] bg-phosphor" : "translate-x-[3px] bg-dim"}`} />
    </button>
  );
}

/** `anchors` gives the two parts ids for links from /settings (not in the Sandbox drawer, where ids could clash). */
export default function EditorSettings({ layouts, anchors }: { layouts?: LayoutPreset[]; anchors?: boolean }) {
  const [p, set] = usePrefs();
  const pick = <K extends keyof Prefs>(k: K, list: readonly Prefs[K][], names: (v: Prefs[K]) => string, title: string) => (
    <label className={row}>
      <span className={label}>{title}</span>
      <select className={select} value={String(p[k])}
              onChange={(e) => set({ [k]: list.find((v) => String(v) === e.target.value) } as Partial<Prefs>)}>
        {list.map((v) => <option key={String(v)} value={String(v)}>{names(v)}</option>)}
      </select>
    </label>
  );
  const toggle = (k: "ligatures" | "wordWrap" | "minimap" | "aiOpen", title: string) => (
    <div className={row}><span className={label}>{title}</span><Toggle name={title} on={p[k]} onChange={(v) => set({ [k]: v })} /></div>
  );

  return (
    <div className="space-y-4">
      <section>
        <h3 className="text-[10px] uppercase tracking-wider text-ghost mb-1">Editor</h3>
        {pick("theme", THEMES, (v) => THEME_LABEL[v], "Theme")}
        <label className={row}>
          <span className={label}>Font size</span>
          <span className="flex items-center gap-2">
            <input type="range" min={FONT_SIZE.min} max={FONT_SIZE.max} value={p.fontSize} aria-label="Font size"
                   onChange={(e) => set({ fontSize: Number(e.target.value) })} className="accent-[#00e87a] w-28" />
            <span className="font-mono text-[11px] text-bright w-6 text-right">{p.fontSize}</span>
          </span>
        </label>
        {pick("font", FONTS, (v) => FONT_LABEL[v], "Font")}
        {toggle("ligatures", "Ligatures")}
        {pick("tabSize", TAB_SIZES, (v) => `${v} spaces`, "Tab size")}
        {toggle("wordWrap", "Word wrap")}
        {toggle("minimap", "Minimap")}
        {pick("lineNumbers", LINE_NUMBERS, (v) => LINES_LABEL[v], "Line numbers")}
        {pick("cursor", CURSORS, cap, "Cursor")}
      </section>
      <section id={anchors ? "sandbox" : undefined} className="settings-target scroll-mt-24">
        <h3 className="text-[10px] uppercase tracking-wider text-ghost mb-1">Sandbox</h3>
        <div className={row}>
          <span className={label}>Waveform colour</span>
          <span className="flex gap-1.5" role="radiogroup" aria-label="Waveform colour">
            {WAVE_COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={p.waveColor === c} aria-label={cap(c)} title={cap(c)}
                      onClick={() => set({ waveColor: c })}
                      className={`w-5 h-5 rounded border-2 ${p.waveColor === c ? "border-bright" : "border-transparent"}`}
                      style={{ background: WAVE_HEX[c] }} />
            ))}
          </span>
        </div>
        {toggle("aiOpen", "AI panel starts open")}
        {layouts && (
          <div className={row}>
            <span className={label}>Layout</span>
            <span className="flex flex-wrap justify-end gap-1.5">
              {layouts.map((l) => (
                <button key={l.label} type="button" onClick={l.apply}
                        className="px-2 py-1 rounded border border-rim text-[11px] font-mono text-pale hover:border-phosphor/50 hover:text-phosphor">{l.label}</button>
              ))}
            </span>
          </div>
        )}
      </section>
      <button type="button" onClick={() => set(DEFAULT_PREFS)} className="text-[11px] font-mono text-dim hover:text-danger">Reset to defaults</button>
    </div>
  );
}
