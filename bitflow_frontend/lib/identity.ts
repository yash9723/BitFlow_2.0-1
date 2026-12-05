/**
 * lib/identity.ts — what a learner writes about themselves on /u/<username>: a short bio, up to 4 links,
 * a pixel avatar (lib/avatar.ts) and up to 6 pinned pieces of work. Checks a PATCH /api/profile body
 * without the database. Self-check: scripts/identity.check.ts.
 */
import { decodeAvatar, encodeAvatar, validAvatar } from "./avatar";

export const MAX_BIO = 160;
export const MAX_LINKS = 4;
export const MAX_PINNED = 6;

/** A pinned item: "s:<share id>" (a public shared design) or "ip:<package name>". */
export const PIN_RE = /^(s:[\w-]{1,32}|ip:[a-z0-9][a-z0-9-]{0,63})$/;

/** An https link, shown as host + path. Anything else (javascript:, http:, too long) is refused. */
export function cleanLink(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 200) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password ? u.toString() : null;
  } catch { return null; }
}
export const linkLabel = (href: string) => href.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "");

export const parseJsonList = (json: string | null | undefined): string[] => {
  try { const v = JSON.parse(json ?? "[]"); return Array.isArray(v) ? v.filter((s) => typeof s === "string") : []; } catch { return []; }
};

export type ProfileEdit = Partial<{ bio: string | null; links: string | null; avatar: string | null; pinned: string | null }>;

/**
 * The columns a PATCH would change, or why it's refused. Bio, links and pins only show on a public profile,
 * which under-18s can't have, so they may only change their avatar. Pins are checked against the
 * owner's work by the route; here only their form.
 */
export function profileEdit(body: unknown, minor: boolean): { data: ProfileEdit } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: ProfileEdit = {};
  if ("avatar" in b) {
    if (b.avatar === null) data.avatar = null;   // back to the default
    else {
      const a = decodeAvatar(b.avatar);
      if (!a || !validAvatar(a)) return { error: "That avatar isn't valid." };
      data.avatar = encodeAvatar(a);
    }
  }
  const publicOnly = ["bio", "links", "pinned"].filter((k) => k in b);
  if (publicOnly.length && minor) return { error: "A bio, links and pinned work are for public profiles, which aren't available under 18." };
  if ("bio" in b) {
    if (b.bio !== null && typeof b.bio !== "string") return { error: "The bio must be text." };
    const bio = typeof b.bio === "string" ? b.bio.replace(/\s+/g, " ").trim() : "";
    if (bio.length > MAX_BIO) return { error: `Keep the bio under ${MAX_BIO} characters.` };
    data.bio = bio || null;
  }
  if ("links" in b) {
    if (!Array.isArray(b.links) || b.links.length > MAX_LINKS) return { error: `Give at most ${MAX_LINKS} links.` };
    const links: string[] = [];
    for (const l of b.links) {
      if (typeof l === "string" && !l.trim()) continue;
      const ok = cleanLink(l);
      if (!ok) return { error: "Links must be full https:// addresses." };
      if (!links.includes(ok)) links.push(ok);
    }
    data.links = links.length ? JSON.stringify(links) : null;
  }
  if ("pinned" in b) {
    if (!Array.isArray(b.pinned) || b.pinned.length > MAX_PINNED) return { error: `Pin at most ${MAX_PINNED} items.` };
    if (!b.pinned.every((p) => typeof p === "string" && PIN_RE.test(p))) return { error: "One of the pinned items isn't valid." };
    const pinned = [...new Set(b.pinned as string[])];
    data.pinned = pinned.length ? JSON.stringify(pinned) : null;
  }
  if (!Object.keys(data).length) return { error: "Nothing to change." };
  return { data };
}
