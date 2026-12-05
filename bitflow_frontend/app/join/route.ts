/**
 * GET /join?ref=<username> — an invite link (lib/invites.ts): remembers who invited you for 30 days and opens sign-up.
 * Signed in already, it just goes to the dashboard.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { REF_COOKIE, inviterFor } from "@/lib/invites";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (await getSessionUser()) return NextResponse.redirect(new URL("/dashboard", request.url), 307);
  const inviter = await inviterFor(new URL(request.url).searchParams.get("ref"));
  const res = NextResponse.redirect(new URL(`/login?mode=register${inviter ? "&invited=1" : ""}`, request.url), 307);
  if (inviter) res.cookies.set(REF_COOKIE, inviter.username, { maxAge: 30 * 86_400, httpOnly: true, sameSite: "lax", secure: process.env.HTTPS === "true" || (process.env.NODE_ENV === "production" && process.env.HTTPS !== "false"), path: "/" });
  return res;
}
