/**
 * GET /api/core/parts — your own accepted Verilog for the RISC-V steps, newest first pick, for /core to run:
 * { signedIn, parts: { "rv-alu": "module rv_alu ...", ... } }. Only what you wrote; there is no reference design to send.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { CPU_SLUG, PARTS } from "@/lib/core/machine";
import { reportError } from "@/lib/error-log";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ signedIn: false, parts: {} });
  try {
    const steps = await prisma.question.findMany({ where: { slug: { in: [...PARTS.map((p) => p.slug), CPU_SLUG] } }, select: { id: true, slug: true } });
    const found = await Promise.all(steps.map(async (s) => {
      const best = await prisma.submission.findFirst({
        where: { userId: user.id, problemId: s.id, accepted: true, language: "verilog" }, orderBy: { createdAt: "desc" }, select: { designCode: true },
      });
      return [s.slug, best?.designCode] as const;
    }));
    return NextResponse.json({ signedIn: true, parts: Object.fromEntries(found.filter(([, code]) => code)) });
  } catch (err) {
    await reportError("[core/parts GET]", err);
    return NextResponse.json({ error: "Couldn't load your parts." }, { status: 500 });
  }
}
