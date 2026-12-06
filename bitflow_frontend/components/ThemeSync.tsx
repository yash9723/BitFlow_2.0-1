"use client";
/**
 * components/ThemeSync.tsx — keeps <html data-theme data-accent> on the reader's site theme (lib/prefs.ts) after the
 * first paint, which the inline script in app/layout.tsx handles: a change in settings, prefs arriving from the
 * server after sign-in, and the device switching between light and dark while the theme is "system".
 * Mounted once in the root layout, so usePrefs also loads a signed-in reader's prefs on every page.
 */
import { useEffect } from "react";
import { readPrefs, usePrefs } from "@/hooks/usePrefs";

export default function ThemeSync() {
  const [prefs] = usePrefs();
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const p = readPrefs();   // the store, not this render: hydration renders the defaults first
      const d = document.documentElement;
      d.dataset.theme = p.siteTheme === "light" || (p.siteTheme === "system" && mq.matches) ? "light" : "dark";
      d.dataset.accent = p.siteAccent;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [prefs.siteTheme, prefs.siteAccent]);
  return null;
}
