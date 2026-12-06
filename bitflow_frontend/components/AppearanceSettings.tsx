"use client";
/**
 * components/AppearanceSettings.tsx — the site theme (dark, light, or the device's setting) and accent colour
 * (lib/prefs.ts siteTheme, siteAccent). ThemePicker is the control itself, used in the account menu
 * (components/SiteHeader.tsx, as menu items) and in profile settings. A change applies at once (components/ThemeSync.tsx)
 * and is saved with the reader's other prefs, so it follows them to other devices.
 */
import { SITE_ACCENTS, SITE_THEMES, type Prefs } from "@/lib/prefs";
import { usePrefs } from "@/hooks/usePrefs";

const THEME_LABEL: Record<Prefs["siteTheme"], string> = { dark: "Dark", light: "Light", system: "Device" };
const ACCENT_LABEL: Record<Prefs["siteAccent"], string> = { phosphor: "Phosphor green", amber: "Amber", cyan: "Cyan", magenta: "Magenta" };

/** In a menu the options are menuitemradio; elsewhere, radios in a radiogroup. */
export function ThemePicker({ inMenu = false }: { inMenu?: boolean }) {
  const [p, set] = usePrefs();
  const item = inMenu ? "menuitemradio" : "radio";
  const group = inMenu ? "group" : "radiogroup";
  return (
    <div className="space-y-2">
      <div role={group} aria-label="Site theme" className="grid grid-cols-3 rounded-lg border border-rim p-0.5 bg-void">
        {SITE_THEMES.map((t) => (
          <button key={t} type="button" role={item} aria-checked={p.siteTheme === t} onClick={() => set({ siteTheme: t })}
                  title={t === "system" ? "Follow the device's light or dark setting" : undefined}
                  className={`rounded-md py-1 text-[11px] transition-colors ${p.siteTheme === t ? "bg-surface text-bright" : "text-ghost hover:text-bright"}`}>
            {THEME_LABEL[t]}
          </button>
        ))}
      </div>
      <div role={group} aria-label="Accent colour" className="flex gap-2">
        {SITE_ACCENTS.map((a) => (
          <button key={a} type="button" role={item} aria-checked={p.siteAccent === a} aria-label={ACCENT_LABEL[a]} title={ACCENT_LABEL[a]}
                  onClick={() => set({ siteAccent: a })} data-accent={a}
                  className={`accent-swatch w-6 h-6 rounded-full border-2 ${p.siteAccent === a ? "border-bright" : "border-transparent"}`} />
        ))}
      </div>
    </div>
  );
}

export default function AppearanceSettings() {
  return (
    <div className="border border-rim rounded-xl p-5 bg-pit">
      <h2 className="text-[11px] uppercase tracking-wider text-ghost mb-3">Appearance</h2>
      <ThemePicker />
      <p className="mt-3 text-[11px] text-dim">The whole site, on every device you sign in on. The code editor keeps its own theme (below).</p>
    </div>
  );
}
