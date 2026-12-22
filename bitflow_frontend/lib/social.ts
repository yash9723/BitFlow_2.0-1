/**
 * lib/social.ts — stars, follows, the activity feed and notifications (Phase 3 of the community plan).
 * Pure: what each kind means and says, who is named, cursors. The database side is lib/social-server.ts.
 * Under-18s may star and follow, but are counted, never listed or named: a notification from one says
 * "Someone". Activity is recorded for adults only. Self-check: scripts/social.check.ts.
 */
import { isMinor, type PrivacyUser } from "./privacy";

export const FEED_PAGE = 20;
export const NOTIFY_PAGE = 30;
export const TRENDING_DAYS = 7;
export const COMMENTS_PER_10_MIN = 5;

export type StarKind = "repo" | "ip";
export const isStarKind = (k: unknown): k is StarKind => k === "repo" || k === "ip";

export type ActivityKind = "repo" | "repo-update" | "ip" | "credential" | "certificate" | "solve";
const ACTIVITY_VERB: Record<ActivityKind, string> = {
  repo: "published the repo", "repo-update": "updated the repo", ip: "published the IP block",
  credential: "earned the credential", certificate: "earned the certificate", solve: "solved",
};
export const activityText = (kind: string, title: string) => `${ACTIVITY_VERB[kind as ActivityKind] ?? "did"} ${title}`;

export type NotifyKind = "follow" | "star" | "fork" | "comment";
/** "arjun starred tiny-alu", or "Someone ..." when the actor isn't named. */
export function notifyText(kind: string, actor: string | null, title: string | null): string {
  const who = actor ?? "Someone";
  switch (kind) {
    case "follow":  return `${who} followed you`;
    case "star":    return `${who} starred ${title ?? "your work"}`;
    case "fork":    return `${who} forked ${title ?? "your design"}`;
    case "comment": return `${who} commented on ${title ?? "your repo"}`;
    case "admin":   return `From BitFlow staff: ${title ?? "a message"}`;   // never names the staff member
    case "league":  return title ?? "Your league week has ended";               // lib/leagues-server.ts
    case "core":    return title ?? "Someone passed your CPU in the Core League";   // lib/core/league-server.ts
    default:        return `${who} did something`;
  }
}

/** The actor id a notification may store: null for an under-18 (never named to others). */
export const namedActor = (u: PrivacyUser & { id: string }) => (isMinor(u) ? null : u.id);

/** A feed or notification page cursor: an ISO time, or null for the first page. */
export function parseCursor(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "3 followers", "1 follower". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
