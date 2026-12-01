/** app/studio/transistors/page.tsx — the transistor lab and its sizing challenges (components/studio/TransistorLab.tsx). Public; signed-in learners see what they solved. */

import StudioShell from "@/components/studio/StudioShell";
import { TransistorLab } from "@/components/studio/loaders";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/studio/transistors", "Transistor lab", "Size the transistors of a CMOS inverter, NAND or NOR and see its voltage transfer curve, switching threshold, noise margins, delays and energy, simulated in your browser. Sizing challenges earn XP.");

export default async function Page({ searchParams }: { searchParams: { c?: string } }) {
  const user = await getSessionUser();
  const rows = user ? await prisma.lessonProgress.findMany({ where: { userId: user.id, kind: "challenge", done: true, slug: { startsWith: "mos-" } }, select: { slug: true } }) : [];
  return (
    <StudioShell title="Transistor lab" path="/studio/transistors">
      <p className="mb-4 max-w-2xl text-[13px] text-ghost">
        Every logic gate is a few transistors. Change their widths and watch the gate switch earlier or later, faster or slower, for more or less energy.
        Pick a challenge to size a gate against targets; a first pass earns XP.{user ? "" : " Sign in to keep your XP."}
      </p>
      <TransistorLab solved={rows.map((r) => r.slug)} initial={typeof searchParams.c === "string" ? searchParams.c : undefined} />
    </StudioShell>
  );
}
