"use client";
/**
 * hooks/usePrefs.ts — the reader's preferences (lib/prefs.ts), shared by every editor on the page and the site theme.
 * Read from localStorage at once (no flash), then from the server once per page load when signed in; a change
 * is saved locally at once and to the server (PUT /api/prefs) half a second after the last one.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_PREFS, diffPrefs, parsePrefs, type Prefs } from "@/lib/prefs";

const KEY = "bitflow_prefs";
let current: Prefs | null = null;
let fetched = false;
let signedIn = false;
let saveTimer = 0;
const put = (p: Prefs) => fetch("/api/prefs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) }).catch(() => {});
const listeners = new Set<() => void>();

function read(): Prefs {
  if (!current) { try { current = parsePrefs(localStorage.getItem(KEY)); } catch { current = DEFAULT_PREFS; } }
  return current;
}
function set(p: Prefs) {
  current = p;
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: this tab only */ }
  listeners.forEach((l) => l());
}
/** The current prefs outside React (components/ThemeSync.tsx). */
export const readPrefs = () => read();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const { user } = useAuth();
  const prefs = useSyncExternalStore(subscribe, read, () => DEFAULT_PREFS);
  useEffect(() => {
    // Signing out leaves nothing behind for the next person on this browser.
    if (!user && signedIn) { signedIn = false; fetched = false; try { localStorage.removeItem(KEY); } catch { /* none */ } set(DEFAULT_PREFS); }
    if (user) signedIn = true;
    if (!user || fetched) return;
    fetched = true;
    fetch("/api/prefs").then((r) => (r.ok ? r.json() : undefined)).then((p) => {
      if (p) set(parsePrefs(p));
      else if (p === null && Object.keys(diffPrefs(read())).length) put(read());   // first sign-in: keep what this browser had
    }).catch(() => { fetched = false; });
  }, [user]);
  const update = useCallback((patch: Partial<Prefs>) => {
    const next = parsePrefs({ ...read(), ...patch });
    set(next);
    if (!user) return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => put(next), 500);
  }, [user]);
  return [prefs, update];
}
