"use client";
/** components/PwaRegister.tsx — registers public/sw.js in production builds only (dev and e2e servers stay uncached). */
import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* private mode or blocked: the site works without it */ });
  }, []);
  return null;
}
