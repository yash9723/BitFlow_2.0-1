"use client";
/**
 * components/UserLink.tsx — a link to /u/<username> that shows a small profile card (GET /api/u/[username]/card)
 * after the mouse rests on it for 300 ms, or when it gets keyboard focus. Touch screens just follow the link.
 * A profile search wouldn't list (private, under 18, banned) gets no card: the API answers 404.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import UserFace from "@/components/UserFace";
import ProfileBanner from "@/components/ProfileBanner";
import { ACCENTS, decodeBanner, type Accent } from "@/lib/look";

type Card = { username: string; avatar: string | null; photo: string | null; status: string | null; banner: string | null; accent: Accent; bio: string | null; followers: number; repos: number; xp: number; joined: string };

const cards = new Map<string, Promise<Card | null>>();   // one fetch per username per page
const load = (u: string) => {
  if (!cards.has(u)) cards.set(u, fetch(`/api/u/${encodeURIComponent(u)}/card`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cards.get(u)!;
};

export default function UserLink({ username, className = "", children }: { username: string; className?: string; children?: React.ReactNode }) {
  const [card, setCard] = useState<Card | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const open = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const c = await load(username);
      const r = link.current?.getBoundingClientRect();
      if (!c || !r) return;
      setCard(c);
      setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - 296)), top: r.bottom + 6 > window.innerHeight - 250 ? r.top - 246 : r.bottom + 6 });
    }, 300);
  };
  const close = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setPos(null), 150); };

  useEffect(() => {
    if (!pos) return;
    const shut = () => setPos(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") shut(); };
    window.addEventListener("scroll", shut, true);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", shut, true); window.removeEventListener("keydown", onKey); };
  }, [pos]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <>
      <Link ref={link} href={`/u/${encodeURIComponent(username)}`} className={className}
            onPointerEnter={(e) => { if (e.pointerType === "mouse") open(); }} onPointerLeave={close}
            onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) open(); }} onBlur={close}>
        {children ?? username}
      </Link>
      {pos && card && (   // spans, so the card is valid inside a <p> or <span>
        <span role="tooltip" onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={close}
              style={{ left: pos.left, top: pos.top }}
              className="fixed z-[90] block w-72 rounded-lg border border-rim bg-pit p-3 shadow-2xl text-left font-sans whitespace-normal overflow-hidden">
          {card.banner && decodeBanner(card.banner) && <span className="block -mx-3 -mt-3 mb-2"><ProfileBanner banner={decodeBanner(card.banner)!} /></span>}
          <span className="flex items-center gap-3">
            <UserFace photo={card.photo} avatar={card.avatar} seed={card.username} size={40} />
            <span className="block min-w-0">
              <span className="block font-semibold text-bright truncate">{card.username}</span>
              <span className="block text-[10.5px] font-mono text-dim">joined {card.joined}</span>
            </span>
          </span>
          {card.status && <span className="mt-2 block text-[11.5px] truncate" style={{ color: ACCENTS[card.accent] ?? ACCENTS.phosphor }}>{card.status}</span>}
          {card.bio && <span className="mt-2 block text-[12px] text-pale line-clamp-3 break-words">{card.bio}</span>}
          <span className="mt-2 block text-[11px] font-mono text-ghost">
            {card.followers} {card.followers === 1 ? "follower" : "followers"} · {card.repos} {card.repos === 1 ? "repo" : "repos"} · {card.xp.toLocaleString("en-US")} XP
          </span>
        </span>
      )}
    </>
  );
}
