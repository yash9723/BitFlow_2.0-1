"use client";
/**
 * components/AppearanceSettings.tsx — the site theme and accent colour (lib/prefs.ts siteTheme, siteAccent). Every
 * theme tile is a live preview: it carries the theme's own data-theme / data-skin, so it draws with that theme's real
 * colours. ThemePicker is the compact control for the account menu (components/SiteHeader.tsx, as menu items); the
 * default export is the gallery in profile settings. A change applies at once (components/ThemeSync.tsx) and is saved
 * with the reader's other prefs, so it follows them to other devices.
 */
import { SITE_ACCENTS, SITE_SKINS, SITE_THEMES, resolveTheme, type Prefs } from "@/lib/prefs";
import { usePrefs } from "@/hooks/usePrefs";
import { SettingBlock, SettingRow, SettingsGroup } from "@/components/settings/ui";

type Theme = Prefs["siteTheme"];
const THEME_INFO: Record<Theme, { label: string; note: string }> = {
  dark: { label: "Dark", note: "The original: near-black and phosphor." },
  light: { label: "Light", note: "Soft off-white." },
  system: { label: "Device", note: "Dark or Light, following your device." },
  paper: { label: "Paper", note: "Plain white, no tint." },
  datasheet: { label: "Datasheet", note: "Warm paper and blue pen." },
  blueprint: { label: "Blueprint", note: "Navy sheet, ice lines, drafting grid." },
  crt: { label: "Amber CRT", note: "A warm terminal with scanlines." },
  midnight: { label: "Midnight", note: "Violet night and pink, after Dracula." },
  nord: { label: "Nord", note: "Calm polar slate and frost, after Nord." },
  contrast: { label: "High contrast", note: "Black, white and signal yellow." },
};
const ACCENT_LABEL: Record<Prefs["siteAccent"], string> = { phosphor: "Phosphor green", amber: "Amber", cyan: "Cyan", magenta: "Magenta" };

/** A small page drawn in one theme's colours. "system" shows Dark and Light side by side. */
function Preview({ theme, big = false }: { theme: Theme; big?: boolean }) {
  if (theme === "system") {
    return (
      <span className="flex h-full w-full overflow-hidden">
        <span className="w-1/2 overflow-hidden"><Preview theme="dark" big={big} /></span>
        <span className="w-1/2 overflow-hidden"><Preview theme="light" big={big} /></span>
      </span>
    );
  }
  const { tone, skin } = resolveTheme(theme, false);
  return (
    <span data-theme={tone} data-skin={skin ?? undefined}
          className={`skin-tex relative flex h-full w-full flex-col bg-void ${big ? "p-2 gap-1.5" : "p-1 gap-[3px]"}`}>
      <span className={`block rounded-[2px] bg-pit border border-rim ${big ? "h-2.5" : "h-1.5"}`} />
      <span className={`block rounded-full bg-bright ${big ? "h-1.5 w-3/4" : "h-1 w-3/4"}`} />
      <span className={`block rounded-full bg-dim ${big ? "h-1 w-1/2" : "h-[3px] w-1/2"}`} />
      <span className={`absolute rounded-full bg-phosphor ${big ? "bottom-2 right-2 h-2.5 w-6" : "bottom-1 right-1 h-1.5 w-3"}`} />
    </span>
  );
}

function AccentPicker({ inMenu }: { inMenu: boolean }) {
  const [p, set] = usePrefs();
  const fixed = p.siteTheme in SITE_SKINS && SITE_SKINS[p.siteTheme as keyof typeof SITE_SKINS].accent;
  return (
    <div role={inMenu ? "group" : "radiogroup"} aria-label="Accent colour" className="flex items-center gap-2">
      {SITE_ACCENTS.map((a) => (
        <button key={a} type="button" role={inMenu ? "menuitemradio" : "radio"} aria-checked={p.siteAccent === a} aria-label={ACCENT_LABEL[a]}
                title={fixed ? `${THEME_INFO[p.siteTheme].label} has its own accent` : ACCENT_LABEL[a]} disabled={fixed}
                onClick={() => set({ siteAccent: a })} data-accent={a}
                className={`accent-swatch w-6 h-6 rounded-full border-2 disabled:opacity-25 disabled:cursor-not-allowed ${p.siteAccent === a && !fixed ? "border-bright" : "border-transparent"}`} />
      ))}
      {fixed && !inMenu && <span className="text-[11px] text-dim">{THEME_INFO[p.siteTheme].label} brings its own.</span>}
    </div>
  );
}

/** The account menu's control: every theme as a small tile, then the accent. */
export function ThemePicker({ inMenu = false }: { inMenu?: boolean }) {
  const [p, set] = usePrefs();
  return (
    <div className="space-y-2">
      <div role={inMenu ? "group" : "radiogroup"} aria-label="Site theme" className="grid grid-cols-5 gap-1.5">
        {SITE_THEMES.map((t) => (
          <button key={t} type="button" role={inMenu ? "menuitemradio" : "radio"} aria-checked={p.siteTheme === t}
                  aria-label={THEME_INFO[t].label} title={THEME_INFO[t].label} onClick={() => set({ siteTheme: t })}
                  className={`h-6 rounded-[5px] overflow-hidden ring-offset-1 ring-offset-pit transition-shadow ${p.siteTheme === t ? "ring-2 ring-phosphor" : "ring-1 ring-rim hover:ring-ghost"}`}>
            <Preview theme={t} />
          </button>
        ))}
      </div>
      <p className="text-[11px] text-dim">Theme: <span className="text-pale">{THEME_INFO[p.siteTheme].label}</span></p>
      <AccentPicker inMenu={inMenu} />
    </div>
  );
}

export default function AppearanceSettings() {
  const [p, set] = usePrefs();
  return (
    <div className="space-y-6">
      <SettingsGroup id="theme" title="Theme" description="The whole site, on every device you sign in on. The code editor keeps its own theme (Settings → Editor).">
        <SettingBlock>
          <div role="radiogroup" aria-label="Site theme" className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {SITE_THEMES.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={p.siteTheme === t} onClick={() => set({ siteTheme: t })}
                      className={`group flex flex-col justify-start text-left rounded-lg p-1.5 transition-colors ${p.siteTheme === t ? "bg-shaft ring-2 ring-phosphor" : "ring-1 ring-rim hover:bg-shaft/60"}`}>
                <span className="block h-20 rounded-md overflow-hidden ring-1 ring-rim/60"><Preview theme={t} big /></span>
                <span className="flex items-center justify-between gap-2 mt-2 px-0.5">
                  <span className="text-[12.5px] font-semibold text-bright">{THEME_INFO[t].label}</span>
                  {p.siteTheme === t && <span className="font-term text-[10px] uppercase text-phosphor">On</span>}
                </span>
                <span className="block px-0.5 pb-0.5 text-[11px] leading-snug text-dim">{THEME_INFO[t].note}</span>
              </button>
            ))}
          </div>
        </SettingBlock>
        <SettingRow label="Accent" hint="Links, buttons and highlights. Some themes bring their own.">
          <AccentPicker inMenu={false} />
        </SettingRow>
      </SettingsGroup>
    </div>
  );
}
