/** GET /api/admin/newcomers?days=30 — how far the accounts of the last weeks got (lib/newcomers.ts). Totals only. */
import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/auth-utils";
import { newcomers } from "@/lib/newcomers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await adminDenied(); if (denied) return denied;
  const days = Math.min(Math.max(Math.floor(Number(new URL(request.url).searchParams.get("days"))) || 30, 1), 365);
  return NextResponse.json({ days, steps: await newcomers(days) });
}
