/**
 * app/u/[username]/solved/[slug]/[key]/opengraph-image.tsx — the link preview for a shared solve: avatar, name, problem,
 * tries. Same rule as the page (lib/share-cards.ts); anyone else gets a plain card.
 */
import { ImageResponse } from "next/og";
import { SIZE, decodeAvatar, defaultAvatar } from "@/lib/avatar";
import { solvedCard } from "@/lib/share-cards";

export const alt = "Solved on BitFlow";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function SolvedImage({ params }: { params: { username: string; slug: string; key: string } }) {
  const c = await solvedCard(params.username, params.slug, params.key);
  const a = decodeAvatar(c?.avatar) ?? defaultAvatar(c?.username ?? "bitflow");
  const px = 18;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 64, padding: 80, background: "#07080a", color: "#e8e9ee" }}>
        <div style={{ display: "flex", padding: 4, background: "#00e87a" }}>
          <div style={{ display: "flex", flexWrap: "wrap", width: SIZE * px, height: SIZE * px, background: a.palette[0] }}>
            {a.cells.map((v, i) => <div key={i} style={{ width: px, height: px, background: a.palette[v] }} />)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 28, letterSpacing: 6, color: "#00e87a" }}>{c ? "SOLVED" : "BITFLOW"}</div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, marginTop: 12 }}>{c?.title ?? "Verilog problems, graded"}</div>
          {c && <div style={{ display: "flex", fontSize: 34, marginTop: 24, color: "#c9cbd6" }}>
            {c.username} · {c.difficulty}{c.tries === null ? "" : c.tries === 1 ? " · first try" : ` · ${c.tries} tries`}
          </div>}
        </div>
      </div>
    ),
    size,
  );
}
