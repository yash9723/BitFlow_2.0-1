/**
 * lib/admin-rules.ts — the checks behind the admin editing tools, kept free of the database so
 * scripts/admin.check.ts can run them.
 */
const MAX_SOURCE_CHARS = 512 * 1024;

/** Fields that decide what passes: changing one means re-checking the reference solution. */
const GRADING_FIELDS = ["starterCode", "publicTestbench", "hiddenTestbench", "hiddenTestcases"] as const;

export interface ProblemEdit {
  data: Record<string, string | number | boolean | null>;
  /** The reference must still pass and the starter must still fail before this is saved. */
  gradingChanged: boolean;
}

/** What an admin's PATCH would change, or why it can't be accepted. Unknown fields are ignored. */
export function problemEdit(body: unknown): ProblemEdit | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: ProblemEdit["data"] = {};

  for (const k of ["title", "statement", "difficulty", "category"] as const) {
    if (b[k] === undefined) continue;
    if (typeof b[k] !== "string" || !(b[k] as string).trim()) return { error: `${k} can't be empty.` };
    if ((b[k] as string).length > (k === "statement" ? MAX_SOURCE_CHARS : 200)) return { error: `${k} is too long.` };
    data[k] = b[k] as string;
  }
  if (b.tags !== undefined) {
    if (!Array.isArray(b.tags) || !b.tags.every((t) => typeof t === "string")) return { error: "tags must be a list of strings." };
    data.tags = JSON.stringify(b.tags.map((t) => t.trim()).filter(Boolean));
  }
  if (b.xpReward !== undefined) {
    if (!Number.isInteger(b.xpReward) || (b.xpReward as number) < 0 || (b.xpReward as number) > 5000) return { error: "XP must be a whole number from 0 to 5000." };
    data.xpReward = b.xpReward as number;
  }
  if (b.archived !== undefined) {
    if (typeof b.archived !== "boolean") return { error: "archived must be true or false." };
    data.archived = b.archived;
  }

  for (const k of ["starterCode", "publicTestbench"] as const) {
    if (b[k] === undefined) continue;
    if (typeof b[k] !== "string" || (k === "starterCode" && !(b[k] as string).trim())) return { error: `${k} can't be empty.` };
    if ((b[k] as string).length > MAX_SOURCE_CHARS) return { error: `${k} exceeds 512 KB.` };
    data[k] = b[k] as string;
  }
  if (b.hiddenTestbench !== undefined) {
    if (b.hiddenTestbench !== null && typeof b.hiddenTestbench !== "string") return { error: "hiddenTestbench must be text." };
    if (typeof b.hiddenTestbench === "string" && b.hiddenTestbench.length > MAX_SOURCE_CHARS) return { error: "hiddenTestbench exceeds 512 KB." };
    data.hiddenTestbench = (b.hiddenTestbench as string | null) || null;
  }
  if (b.hiddenTestcases !== undefined) {
    let cases: unknown = b.hiddenTestcases;
    if (typeof cases === "string") {
      try { cases = JSON.parse(cases); } catch { return { error: "Hidden test cases aren't valid JSON." }; }
    }
    if (!Array.isArray(cases) || !cases.every((c) => c && typeof c === "object" && typeof (c as { testbench?: unknown }).testbench === "string")) {
      return { error: "Hidden test cases must be a JSON list of objects with a testbench." };
    }
    const json = JSON.stringify(cases);
    if (json.length > MAX_SOURCE_CHARS) return { error: "Hidden test cases exceed 512 KB." };
    data.hiddenTestcases = json;
  }

  if (Object.keys(data).length === 0) return { error: "Nothing to change." };
  return { data, gradingChanged: GRADING_FIELDS.some((k) => k in data) };
}

/* ── Staff roles ─────────────────────────────────────────────────────────────── */

export const ROLES = ["STUDENT", "MODERATOR", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

/** What each staff role may do. ADMIN may do everything. */
export const PERMS = [
  "reports", "comments", "content.hide", "activity.read", "users.read", "users.message", "users.note",
  "users.ban", "users.role", "users.delete", "users.profile", "xp", "certificates", "content.edit", "notice", "export", "system",
] as const;
export type Perm = (typeof PERMS)[number];

const MODERATOR: readonly Perm[] = ["reports", "comments", "content.hide", "activity.read", "users.read", "users.message", "users.note"];

export const isStaff = (role: string | null | undefined) => role === "ADMIN" || role === "MODERATOR";

export function can(role: string | null | undefined, perm: Perm): boolean {
  if (role === "ADMIN") return true;
  if (role === "MODERATOR") return MODERATOR.includes(perm);
  return false;
}

/* ── Account actions ─────────────────────────────────────────────────────────── */

export const USER_ACTIONS = {
  promote: "users.role", demote: "users.role", role: "users.role",
  ban: "users.ban", unban: "users.ban", delete: "users.delete",
  "reset-profile": "users.profile", "remove-photo": "users.profile",
  message: "users.message", note: "users.note", xp: "xp",
} as const satisfies Record<string, Perm>;
export type UserAction = keyof typeof USER_ACTIONS;

/** Suspension lengths an admin can pick; null = until unbanned. */
export const BAN_DAYS = [1, 7, 30, null] as const;

/**
 * Why this staff member can't do this to this account, or null. The site must always keep an admin, and only
 * an admin acts on another staff account. `role` is the new role for "role"/"promote"/"demote".
 */
export function userActionProblem(
  action: string,
  actor: { id: string; role: string },
  target: { id: string; role: string; minor: boolean },
  adminCount: number,
  newRole?: string,
): string | null {
  if (!(action in USER_ACTIONS)) return "Unknown action.";
  if (!can(actor.role, USER_ACTIONS[action as UserAction])) return "Your role can't do that.";
  if (target.id === actor.id) return "You can't change your own account here.";
  if (isStaff(target.role) && actor.role !== "ADMIN" && !["message", "note"].includes(action)) return "Only an admin can act on a staff account.";
  const role = action === "promote" ? "ADMIN" : action === "demote" ? "STUDENT" : newRole;
  if (["promote", "demote", "role"].includes(action)) {
    if (!role || !(ROLES as readonly string[]).includes(role)) return "Unknown role.";
    if (role === target.role) return `Already ${role === "STUDENT" ? "a student" : role === "ADMIN" ? "an admin" : "a moderator"}.`;
    if (role !== "STUDENT" && target.minor) return "Staff accounts need an adult.";
  }
  const losesAdmin = target.role === "ADMIN" && (["ban", "delete"].includes(action) || (role !== undefined && role !== "ADMIN" && ["promote", "demote", "role"].includes(action)));
  if (losesAdmin && adminCount <= 1) return "That is the last admin.";
  return null;
}

/** When a suspension of `days` (null = permanent) starting `now` ends. */
export const banEnds = (days: number | null, now = new Date()) => (days === null ? null : new Date(now.getTime() + days * 86_400_000));

/** Whether a ban is still in force: set, and permanent or not yet over. */
export const banActive = (u: { bannedAt: Date | null; bannedUntil?: Date | null }, now = new Date()) =>
  !!u.bannedAt && (!u.bannedUntil || u.bannedUntil > now);

/** What a suspended person reads when they try to sign in. */
export function banMessage(u: { bannedUntil?: Date | null; banReason?: string | null }): string {
  const until = u.bannedUntil ? `suspended until ${u.bannedUntil.toISOString().slice(0, 10)}` : "suspended";
  return `This account is ${until}${u.banReason ? `: ${u.banReason}` : "."}${u.banReason && !/[.!?]$/.test(u.banReason) ? "." : ""}`;
}

/** A reason staff must give for a ban, takedown or XP change: 3-300 characters. */
export function reasonProblem(reason: unknown): string | null {
  if (typeof reason !== "string" || reason.trim().length < 3) return "Give a reason (at least 3 characters).";
  if (reason.length > 300) return "Keep the reason under 300 characters.";
  return null;
}
