/**
 * lib/public-cache.ts — what every visitor sees, kept in Next's data cache, so that opening a page doesn't wake the
 * database. (Neon's free plan has 100 compute hours a month and each wake-up costs at least five minutes: on
 * 2026-12-31 signed-out visits alone were on course to use 130.)
 *
 *   publicRead("questions", ["index"], () => prisma.question.findMany(...))
 *
 * `read` must give the answer for a visitor who isn't signed in: never pass it a viewer.
 *
 * Nobody has to remember to clear it. Every write that goes through lib/prisma.ts clears the group its model belongs
 * to, so a ban, a takedown or a changed privacy setting shows on the next load. Two things don't go through there: a
 * deploy that adds problems (the deployment is part of the key) and changes made outside the site, by a script or in
 * the database console (those show within a day).
 */
import { revalidateTag, unstable_cache } from "next/cache";

export type PublicGroup = "questions" | "notice" | "people";

/** Models no public page shows; writing them clears nothing. Any model not named here counts as "people": clearing too often is cheap. */
const GROUP: Record<string, PublicGroup | null> = {
  Question: "questions", SiteNotice: "notice",
  PageView: null, UserVisit: null, RateLimit: null, Session: null, ErrorLog: null, AuditLog: null, AiUsage: null,
  ContactMessage: null, Feedback: null, PushSubscription: null, ApiToken: null, Project: null, ProjectVersion: null,
};
export const groupOf = (model: string): PublicGroup | null => (model in GROUP ? GROUP[model] : "people");

const tagOf = (group: PublicGroup) => `public:${group}`;
const RELEASE = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || `local-${process.pid}`;

/** Called by lib/prisma.ts after every write. */
export function clearPublic(model: string): void {
  const group = groupOf(model);
  if (!group) return;
  try { revalidateTag(tagOf(group)); } catch { /* a script, or a write inside a cached read: there is no cache to clear */ }
}

// The cache keeps JSON, which would turn dates into strings on the second read only.
interface Marked { $date: string }
export function pack(value: unknown): string {
  return JSON.stringify(value, function (this: Record<string, unknown>, key: string, v: unknown) {
    const raw = this[key];
    if (raw instanceof Map || raw instanceof Set) throw new Error("publicRead: return plain objects and lists, a Map or Set would be lost");
    return raw instanceof Date ? ({ $date: raw.toISOString() } satisfies Marked) : v;
  }) ?? "null";
}
export const unpack = <T>(text: string): T =>
  JSON.parse(text, (_key, v) => (v && typeof v === "object" && typeof (v as Marked).$date === "string" ? new Date((v as Marked).$date) : v)) as T;

/** `read()`, or its answer from the cache. ponytail: one entry holds up to 2 MB; split the key before a list gets near that. */
export async function publicRead<T>(group: PublicGroup, key: string[], read: () => Promise<T>): Promise<T> {
  let failed = false;
  const cached = unstable_cache(
    async () => { try { return pack(await read()); } catch (err) { failed = true; throw err; } },   // a failed read is never kept
    [RELEASE, group, ...key],
    { revalidate: group === "people" ? 86_400 : 30 * 86_400, tags: [tagOf(group)] },
  );
  let text: string;
  try {
    text = await cached();
  } catch (err) {
    if (failed) throw err;
    return read();   // no Next cache here (a script)
  }
  return unpack<T>(text);
}
