/**
 * lib/api-tokens.ts — personal access tokens, so the `bitflow` CLI and CI can call BitFlow as a learner
 * (`Authorization: Bearer bf_…`). Only the token's SHA-256 is stored; the token is shown once when it's made
 * (app/tokens). A token works only on routes that ask for it here (check runs, IP, and the editor extensions' learn /
 * simulate / submit / formal routes), never for the website's own
 * session, and stops working when revoked or when its owner is banned. Self-check: scripts/api-tokens.check.ts.
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { PRIVACY_SELECT } from "@/lib/privacy";

export const TOKEN_PREFIX = "bf_";
export const MAX_ACTIVE_TOKENS = 10;
import { type Scope } from "@/lib/token-scopes";
export { SCOPES, SCOPE_LABEL, DEFAULT_SCOPES, parseScopes, type Scope } from "@/lib/token-scopes";

export const newToken = () => TOKEN_PREFIX + crypto.randomBytes(32).toString("base64url");   // bf_ + 43 chars
export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
export const looksLikeToken = (t: string) => /^bf_[A-Za-z0-9_-]{43}$/.test(t);
/** The part of a token shown in the list, enough to tell two apart. */
export const tokenPrefix = (t: string) => t.slice(0, 9);

/** The bearer token in a request, if it's shaped like one of ours. */
export function bearer(request: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
  return m && looksLikeToken(m[1]) ? m[1] : null;
}

const USER_SELECT = { id: true, username: true, role: true, createdAt: true, bannedAt: true, usernamePending: true, ...PRIVACY_SELECT } as const;

/** The user a valid, unrevoked token with this scope belongs to; null otherwise. */
export async function tokenUser(request: Request, scope: Scope) {
  const token = bearer(request);
  if (!token) return null;
  const row = await prisma.apiToken.findUnique({ where: { hash: hashToken(token) }, include: { user: { select: USER_SELECT } } });
  if (!row || row.revokedAt || !row.scopes.split(" ").includes(scope) || row.user.bannedAt) return null;
  // Last used, to the minute: enough for "is this token still in use?" without a write on every call.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await prisma.apiToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return row.user;
}

/** The signed-in user, or the owner of the request's token for this scope. */
export async function requestUser(request: Request, scope: Scope) {
  return (await getSessionUser()) ?? (await tokenUser(request, scope));
}
