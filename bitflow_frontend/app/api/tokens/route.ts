/**
 * /api/tokens — your personal access tokens (lib/api-tokens.ts). Website session only: a token can't make tokens.
 * GET:  the list (never the tokens themselves).
 * POST { name }: makes one and returns it once, as { token }; only its hash is kept.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { hashToken, MAX_ACTIVE_TOKENS, newToken, parseScopes, tokenPrefix } from "@/lib/api-tokens";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to see your tokens." }, { status: 401 });
  const tokens = await prisma.apiToken.findMany({
    where: { userId: me.id }, orderBy: { createdAt: "desc" },
    select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true, revokedAt: true },
  });
  return NextResponse.json({ tokens });
}

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to make a token." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 10, windowMs: 60 * 60_000, prefix: "api-token", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many new tokens. Try again later." }, { status: 429 });
  const body = await request.json().catch(() => ({}));
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!name) return NextResponse.json({ error: "Give the token a name, e.g. the repo or machine it's for." }, { status: 400 });
  if (await prisma.apiToken.count({ where: { userId: me.id, revokedAt: null } }) >= MAX_ACTIVE_TOKENS) {
    return NextResponse.json({ error: `You have ${MAX_ACTIVE_TOKENS} tokens. Revoke one first.` }, { status: 409 });
  }
  const token = newToken();
  const row = await prisma.apiToken.create({ data: { userId: me.id, name, hash: hashToken(token), prefix: tokenPrefix(token), scopes: parseScopes(body?.scopes) }, select: { id: true } });
  return NextResponse.json({ id: row.id, token }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
