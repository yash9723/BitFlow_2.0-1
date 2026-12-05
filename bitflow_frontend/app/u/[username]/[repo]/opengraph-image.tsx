/**
 * app/u/[username]/[repo]/opengraph-image.tsx — the link preview for a repo: owner/name, description and the
 * first lines of its design. Same visibility rule as the page (lib/repo-server.ts); anyone else gets a plain card.
 */
import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { isRepo, ownerShown, slugProblem } from "@/lib/repo";
import { visibility } from "@/lib/repo-server";

export const alt = "BitFlow repo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function RepoImage({ params }: { params: { username: string; repo: string } }) {
  const s = slugProblem(params.repo) ? null : await prisma.sharedDesign.findFirst({
    where: { slug: params.repo, owner: { username: decodeURIComponent(params.username) } },
    orderBy: { publishedAt: "asc" },
    select: { id: true, title: true, description: true, designCode: true, kind: true, stars: true, forks: true, public: true, slug: true, publishedAt: true,
              owner: { select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } },
  });
  const shown = s && isRepo(s) && ownerShown(s.owner) && (await visibility("design", s.id, s.owner, null)) === "shown" ? s : null;
  const code = shown && shown.kind !== "circuit" ? shown.designCode.split("\n").slice(0, 9).map((l) => l.slice(0, 64)) : [];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: 72, background: "#07080a", color: "#e8e9ee" }}>
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, color: "#00e87a" }}>BITFLOW · REPO</div>
        <div style={{ display: "flex", fontSize: 60, fontWeight: 800, marginTop: 16 }}>
          {shown ? <><span style={{ color: "#9598ac" }}>{shown.owner.username}/</span>{shown.slug}</> : "Repo"}
        </div>
        {shown?.description && <div style={{ display: "flex", fontSize: 28, color: "#c9cbd6", marginTop: 12 }}>{shown.description.slice(0, 110)}</div>}
        {code.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 28, padding: 20, border: "2px solid #1d2028", background: "#0d0f13", fontSize: 22, color: "#9598ac", fontFamily: "monospace" }}>
            {code.map((l, i) => <div key={i} style={{ display: "flex", whiteSpace: "pre" }}>{l || " "}</div>)}
          </div>
        )}
        {shown && <div style={{ display: "flex", fontSize: 28, marginTop: "auto", color: "#c9cbd6" }}>{shown.stars} star{shown.stars === 1 ? "" : "s"} · {shown.forks} fork{shown.forks === 1 ? "" : "s"}</div>}
      </div>
    ),
    size,
  );
}
