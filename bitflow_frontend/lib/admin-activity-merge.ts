/** lib/admin-activity-merge.ts — the pure half of lib/admin-activity.ts (no database), run by scripts/admin.check.ts. */

export const ACTIVITY_KINDS = ["signin", "run", "submit", "xp", "post", "follow", "star", "comment", "report", "visit", "staff"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export interface ActivityItem {
  at: string;          // ISO time
  kind: ActivityKind;
  userId: string | null;
  username: string | null;
  title: string;
  href?: string;
  detail?: string;
  /** Unique across sources: kind + row id. */
  key: string;
}

/** Newest first, at most `limit`; `next` is the cursor for older items (null when there are none). */
export function mergeTimeline(lists: ActivityItem[][], limit: number): { items: ActivityItem[]; next: string | null } {
  const all = lists.flat().sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.key < b.key ? -1 : 1));
  const items = all.slice(0, limit);
  // Each source returned up to `limit` rows, so nothing older than the last item shown can be trusted to be
  // complete: page on from its time. (Rows sharing that exact millisecond may repeat on the next page.)
  return { items, next: all.length > limit ? items[items.length - 1].at : null };
}

/** The kinds a request asked for (unknown ones dropped); empty = all. */
export const parseKinds = (raw: string | null): ActivityKind[] =>
  (raw ?? "").split(",").filter((k): k is ActivityKind => (ACTIVITY_KINDS as readonly string[]).includes(k));
