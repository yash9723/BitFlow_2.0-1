"use client";
/**
 * components/PwaRegister.tsx — registers public/sw.js in production builds only (dev and e2e servers stay uncached),
 * and asks it to keep each Academy or learning-path page you open, since in-app links don't reach it as navigations.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const READABLE = /^\/(academy|learn)(\/|$)/;

export default function PwaRegister() {
  const path = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* private mode or blocked: the site works without it */ });
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !path || !READABLE.test(path)) return;
    navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ keep: path })).catch(() => {});
  }, [path]);
  return null;
}
