/**
 * lib/search.ts — the pure side of community search (lib/search-server.ts): query cleaning, the LIKE pattern,
 * who may be listed, paging. No database here, so scripts/search.check.ts can test it.
 */
import { isMinor, type PrivacyUser } from "./privacy";

export const SEARCH_PAGE = 30;
export const SEARCH_TABS = ["people", "projects", "ip"] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];
export const PEOPLE_SORTS = ["followers", "new", "xp"] as const;
export type PeopleSort = (typeof PEOPLE_SORTS)[number];

export const asTab = (t: unknown): SearchTab => (SEARCH_TABS as readonly string[]).includes(t as string) ? t as SearchTab : "people";
export const asPeopleSort = (s: unknown): PeopleSort => (PEOPLE_SORTS as readonly string[]).includes(s as string) ? s as PeopleSort : "followers";

/** Trimmed, lowercased, at most 60 characters. */
export const cleanQuery = (q: unknown) => (typeof q === "string" ? q : "").trim().toLowerCase().slice(0, 60);

/** `%q%` for LOWER(col) LIKE: LIKE's own wildcards and the escape character are dropped, so a query is plain text. */
export const likePattern = (q: string) => `%${q.replace(/[%_\\]/g, "")}%`;

/** A paging cursor is an offset into the sorted results. */
export const asOffset = (c: unknown) => {
  const n = Number(c);
  return Number.isInteger(n) && n > 0 && n < 10_000 ? n : 0;
};

export type Listable = PrivacyUser & { id: string; publicProfile: boolean; bannedAt: Date | null; usernamePending?: boolean };

/**
 * The one rule for listing a person anywhere in search: their profile is shown (public, adult, not banned:
 * lib/repo.ts ownerShown), not hidden by reports, and they have picked a username.
 */
export const listable = (u: Listable, hiddenUsers: Set<string>) =>
  u.publicProfile && !u.bannedAt && !isMinor(u) && !hiddenUsers.has(u.id) && !u.usernamePending;
