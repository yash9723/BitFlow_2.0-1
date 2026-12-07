"use client";
/**
 * components/profile/ProfileHeader.tsx — the top of a datasheet profile: banner, face, the name as the part number,
 * a document line (DS-name · Rev · member since), tier and level, status, bio and links, and the actions slot
 * (follow/share/report for visitors, edit/view-as-visitor for the owner). Also the live preview in /settings/profile,
 * which passes unsaved bio and links.
 */
import type { ProfileData } from "@/lib/profile";
import UserFace from "@/components/UserFace";
import ProfileBanner from "@/components/ProfileBanner";
import { levelFromXp, tierFromXp } from "@/lib/levels";
import { linkLabel } from "@/lib/identity";
import type { Look } from "@/lib/look";
import { accentOf, lastActive } from "./sections";

export default function ProfileHeader({ data, avatar, photo, look, bio, links, actions, compact }: {
  data: ProfileData; avatar: string | null; photo: string | null; look: Look;
  bio?: string | null; links?: string[]; actions?: React.ReactNode; compact?: boolean;
}) {
  const name = data.user.username;
  const tier = tierFromXp(data.totalXp);
  const a = accentOf(look.accent);
  const rev = lastActive(data.activity) ?? data.user.createdAt.slice(0, 10);
  const since = new Date(data.user.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const shownBio = bio === undefined ? data.identity.bio : bio;
  const shownLinks = (links ?? data.identity.links).filter(Boolean);
  const face = compact ? 64 : 104;

  return (
    <header className={`rounded-2xl border bg-pit overflow-hidden ${a.rule ?? "border-rim"}`} style={a.ruleColor ? { borderColor: a.ruleColor } : undefined}>
      {look.banner
        ? <ProfileBanner banner={look.banner} label={`${name}'s banner`} />
        : <div aria-hidden className={`${compact ? "h-12" : "h-20"} bg-shaft/70 border-b border-rim/70 bg-[radial-gradient(rgb(var(--bf-rim))_1px,transparent_1px)] [background-size:12px_12px]`} />}
      <div className={compact ? "px-4 pb-4" : "px-6 sm:px-8 pb-7"}>
        <div className="flex flex-col md:flex-row md:items-end gap-x-6 gap-y-3">
          <div style={{ marginTop: -face / 2 }} className="shrink-0">
            <UserFace photo={photo} avatar={avatar} seed={name} size={face} animate
                      label={`${name}'s ${photo ? "photo" : "avatar"}`} className="ring-4 ring-pit rounded-md" />
          </div>
          {/* The name sits below the banner (never over it), so it reads in every theme. */}
          <div className="flex-1 min-w-0 md:pt-4">
            <p className="font-term text-[10.5px] uppercase tracking-[0.16em] text-dim sm:truncate">
              DS-{name} <span aria-hidden>·</span> Rev {rev} <span aria-hidden>·</span> Since {since}
            </p>
            <h1 className={`font-serif ${compact ? "text-2xl" : "text-[34px] sm:text-[40px]"} leading-[1.1] text-bright truncate`}>{name}</h1>
            <p className="mt-1 text-[11px] uppercase tracking-wider">
              <span className={tier.color}>{tier.label}</span>
              <span className="text-dim"> · </span>
              <span className="font-pixel text-[15px] normal-case tracking-normal text-pale">LV {levelFromXp(data.totalXp).level}</span>
            </p>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 md:pb-1">{actions}</div>}
        </div>

        {(look.status || shownBio || shownLinks.length > 0) && (
          <div className={`${compact ? "mt-3" : "mt-5"} max-w-3xl space-y-2.5`}>
            {look.status && <p className={`text-[13.5px] break-words ${a.text}`} style={a.style}>{look.status}</p>}
            {shownBio && <p className="text-[13.5px] leading-relaxed text-pale break-words">{shownBio}</p>}
            {shownLinks.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-0.5">
                {shownLinks.map((l) => (
                  <li key={l}>
                    <a href={l} rel="nofollow ugc noopener noreferrer" target="_blank"
                       className="inline-flex items-center gap-1.5 rounded-full border border-rim px-2.5 py-1 font-mono text-[11px] text-info hover:border-info/50 transition-colors">
                      {linkLabel(l)} <span aria-hidden className="text-dim">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
