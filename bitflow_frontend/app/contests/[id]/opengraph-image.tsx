/**
 * app/contests/[id]/opengraph-image.tsx — the link preview for a shared contest: title, status, problem count.
 * No names: standings stay on the (signed-in) page.
 */
import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import { contestStatus, parseSlugs } from "@/lib/contests";

export const alt = "BitFlow contest";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STATUS = { upcoming: "UPCOMING CONTEST", running: "LIVE CONTEST", ended: "CONTEST RESULTS" } as const;

export default async function ContestImage({ params }: { params: { id: string } }) {
  const c = await prisma.contest.findUnique({ where: { id: params.id } }).catch(() => null);
  const status = c ? contestStatus(c) : null;
  const day = c?.startsAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 96, background: "#07080a", color: "#e8e9ee" }}>
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 6, color: "#00e87a" }}>{status ? `BITFLOW · ${STATUS[status]}` : "BITFLOW"}</div>
        <div style={{ display: "flex", fontSize: 72, fontWeight: 800, marginTop: 16 }}>{c?.title ?? "Verilog contests"}</div>
        {c && <div style={{ display: "flex", fontSize: 34, marginTop: 28, color: "#c9cbd6" }}>
          {status === "upcoming" ? "" : `${parseSlugs(c.problemSlugs).length} problems · `}{day} · graded against hidden tests
        </div>}
      </div>
    ),
    size,
  );
}
