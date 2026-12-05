"use client";
/** The header's inbox: links to /notifications (follows, stars, forks, comments on your repos) with the unread count. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { badgeText } from "@/lib/announcements";

export const NOTIFICATIONS_SEEN = "bitflow:notifications-seen";

export default function NotificationBell() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) { setUnread(0); return; }
    let live = true;
    fetch("/api/notifications").then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && d) setUnread(d.unread ?? 0); }).catch(() => {});
    const clear = () => setUnread(0);
    window.addEventListener(NOTIFICATIONS_SEEN, clear);
    return () => { live = false; window.removeEventListener(NOTIFICATIONS_SEEN, clear); };
  }, [user, pathname]);

  if (!user) return null;
  return (
    <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} title="Notifications"
          className="relative w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-rim text-pale hover:text-bright hover:border-muted transition-colors">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </svg>
      {unread > 0 && (
        <span aria-hidden className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#e0241b] text-white text-[9px] font-bold leading-4 text-center">
          {badgeText(unread)}
        </span>
      )}
    </Link>
  );
}
