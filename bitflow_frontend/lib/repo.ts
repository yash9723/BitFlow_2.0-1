/**
 * lib/repo.ts — public repos: a shared design (SharedDesign) published at /u/<owner>/<slug> with a description,
 * topics and stars. Its code is a snapshot: sharing the project again (POST /api/share with projectId) updates it.
 * Who may publish, the slug, description and topics a PATCH /api/share/[id] may set, when a repo or profile is
 * shown, listed or indexed, and reports. Pure; self-check: scripts/repo.check.ts.
 */
import { isMinor, guardianPending, type PrivacyUser } from "./privacy";

export const MAX_DESC = 200;
export const MAX_TOPICS = 5;
export const REPORTS_TO_HIDE = 3;   // reports that hide a repo or profile until an admin reviews it

/** Lowercase letters, digits and inner dashes, 1-40 characters. */
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
/** Paths under /u/<username>/ the site uses or will use (OG images, Phase 3 tabs). */
export const RESERVED_SLUGS = new Set(["opengraph-image", "twitter-image", "stars", "followers", "following", "repos", "activity", "settings", "solved"]);
export const TOPIC_RE = /^[a-z0-9][a-z0-9-]{0,23}$/;

export function slugProblem(s: unknown): string | null {
  if (typeof s !== "string" || !SLUG_RE.test(s)) return "Use lowercase letters, digits and dashes (up to 40 characters).";
  if (RESERVED_SLUGS.has(s)) return `"${s}" is reserved. Pick another name.`;
  return null;
}

/** "My 4-bit ALU!" → "my-4-bit-alu": a slug suggested from a title. */
export const slugify = (title: string) =>
  title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 40).replace(/-+$/, "") || "design";

export function parseTopics(json: string | null | undefined): string[] {
  try { const v = JSON.parse(json ?? "[]"); return Array.isArray(v) ? v.filter((t) => typeof t === "string" && TOPIC_RE.test(t)) : []; } catch { return []; }
}

export type RepoEdit = Partial<{ slug: string | null; description: string | null; topics: string | null }>;

/**
 * The repo columns a PATCH would change, or why it's refused. slug null unpublishes. Topics may be given as a
 * list or a comma/space separated string; they're lowercased and deduplicated.
 */
export function repoEdit(body: unknown): { data: RepoEdit } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: RepoEdit = {};
  if ("slug" in b) {
    if (b.slug === null) data.slug = null;
    else {
      const p = slugProblem(b.slug);
      if (p) return { error: p };
      data.slug = b.slug as string;
    }
  }
  if ("description" in b) {
    if (b.description !== null && typeof b.description !== "string") return { error: "The description must be text." };
    const d = typeof b.description === "string" ? b.description.replace(/\s+/g, " ").trim() : "";
    if (d.length > MAX_DESC) return { error: `Keep the description under ${MAX_DESC} characters.` };
    data.description = d || null;
  }
  if ("topics" in b) {
    const raw = Array.isArray(b.topics) ? b.topics : typeof b.topics === "string" ? b.topics.split(/[\s,]+/) : null;
    if (!raw) return { error: "Topics must be a list." };
    const topics = Array.from(new Set(raw.filter((t): t is string => typeof t === "string" && !!t.trim()).map((t) => t.trim().toLowerCase().replace(/^#/, ""))));
    if (topics.length > MAX_TOPICS) return { error: `At most ${MAX_TOPICS} topics.` };
    const bad = topics.find((t) => !TOPIC_RE.test(t));
    if (bad) return { error: `"${bad}" isn't a valid topic: lowercase letters, digits and dashes, up to 24 characters.` };
    data.topics = topics.length ? JSON.stringify(topics) : null;
  }
  return { data };
}

type Owner = PrivacyUser & { publicProfile: boolean; bannedAt: Date | null };

/** Why this user can't publish a repo, or null. Repos sit on a public profile, which under-18s can't have. */
export function publishProblem(u: Owner): string | null {
  if (u.bannedAt) return "This account can't publish.";
  if (isMinor(u) || guardianPending(u)) return "Public repos aren't available under 18.";
  if (!u.publicProfile) return "Turn on your public profile first (Profile → Settings): repos live on it.";
  return null;
}

/** An owner whose profile and repos are shown at all: public, adult, not banned. */
export const ownerShown = (u: Owner) => u.publicProfile && !u.bannedAt && !isMinor(u);

/** A share that is a published repo. */
export const isRepo = (s: { public: boolean; slug: string | null; publishedAt: Date | null }) => s.public && !!s.slug && !!s.publishedAt;

export const repoPath = (username: string, slug: string) => `/u/${username}/${slug}`;

/** Where a share lives: its repo page when it's a published repo whose owner is shown, otherwise /s/<id>. */
export const shareHref = (s: { id: string; public: boolean; slug: string | null; publishedAt: Date | null; owner: Owner & { username: string } }) =>
  isRepo(s) && ownerShown(s.owner) ? repoPath(s.owner.username, s.slug!) : `/s/${s.id}`;

/** README.md among a share's extra files (any case), shown on the repo page. */
export const readmeOf = (files: { name: string; content: string }[]) =>
  files.find((f) => f.name.toLowerCase() === "readme.md")?.content ?? null;

export type ReportKind = "design" | "user" | "tile";
export const isReportKind = (k: unknown): k is ReportKind => k === "design" || k === "user" || k === "tile";
