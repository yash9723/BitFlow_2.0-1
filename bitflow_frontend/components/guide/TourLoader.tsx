"use client";
/**
 * components/guide/TourLoader.tsx — starts a guide tour when the address asks for one (?guide=chapter.task) or this tab was in one,
 * and loads nothing otherwise. Never during something that's graded against the clock: contests, mock interviews and
 * assessments (a locked session hides it by style: .bf-locked in app/globals.css).
 */
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { GRADED } from "@/lib/guide/types";

const Tour = dynamic(() => import("@/components/guide/Tour"), { ssr: false });
const KEY = "bf_guide_tour";

export default function TourLoader() {
  const pathname = usePathname() ?? "/", [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (GRADED.test(pathname)) { setId(null); return; }
    const asked = new URLSearchParams(location.search).get("guide");
    if (asked && /^[a-z-]+\.[a-z0-9-]+$/.test(asked)) {
      try { sessionStorage.removeItem(KEY); } catch { /* none */ }
      // No state of our own: that's how the router learns of the new address. Handing it its own state back makes it restore the old one.
      const u = new URL(location.href); u.searchParams.delete("guide"); history.replaceState(null, "", u);
      setId(asked); return;
    }
    if (!pathname.startsWith("/guide")) try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); if (s?.id) setId(s.id); } catch { /* none */ }
  }, [pathname]);
  const close = useCallback(() => { setId(null); try { sessionStorage.removeItem(KEY); } catch { /* none */ } }, []);
  return id ? <Tour key={id} id={id} onClose={close} /> : null;
}
