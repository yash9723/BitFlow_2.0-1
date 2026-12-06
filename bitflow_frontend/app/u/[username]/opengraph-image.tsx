/**
 * app/u/[username]/opengraph-image.tsx — the link preview for a public profile: pixel avatar, name, solved
 * count and XP. Same visibility rule as the page: opted in, adult, not banned, not hidden by reports; anyone
 * else gets a plain card.
 */
import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT, isMinor } from "@/lib/privacy";
import { SIZE, decodeAvatar, defaultAvatar } from "@/lib/avatar";
import { ACCENTS, parseLook } from "@/lib/look";
import { visibility } from "@/lib/repo-server";

export const alt = "BitFlow profile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ProfileImage({ params }: { params: { username: string } }) {
  const u = await prisma.user.findUnique({
    where: { username: decodeURIComponent(params.username) },
    select: { id: true, username: true, avatar: true, bio: true, look: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT, xp: { select: { totalXp: true } } },
  });
  const shown = u && u.publicProfile && !u.bannedAt && !isMinor(u) && (await visibility("user", u.id, u, null)) === "shown" ? u : null;
  const solved = shown ? await prisma.userProgress.count({ where: { userId: shown.id, solved: true } }) : 0;
  const a = decodeAvatar(shown?.avatar) ?? defaultAvatar(shown?.username ?? "bitflow");
  const { status, accent } = parseLook(shown?.look);
  const px = 22;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 64, padding: 80, background: "#07080a", color: "#e8e9ee" }}>
        <div style={{ display: "flex", padding: 4, background: "#00e87a" }}>
          <div style={{ display: "flex", flexWrap: "wrap", width: SIZE * px, height: SIZE * px, background: a.palette[0] }}>
            {a.cells.map((c, i) => <div key={i} style={{ width: px, height: px, background: a.palette[c] }} />)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 28, letterSpacing: 6, color: "#00e87a" }}>BITFLOW</div>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800, marginTop: 12 }}>{shown?.username ?? "Profile"}</div>
          {status && <div style={{ display: "flex", fontSize: 30, color: ACCENTS[accent], marginTop: 12 }}>{status}</div>}
          {shown?.bio && <div style={{ display: "flex", fontSize: 30, color: "#9598ac", marginTop: 16 }}>{shown.bio}</div>}
          {shown && <div style={{ display: "flex", fontSize: 34, marginTop: 28, color: "#c9cbd6" }}>{solved} solved · {(shown.xp?.totalXp ?? 0).toLocaleString()} XP</div>}
        </div>
      </div>
    ),
    size,
  );
}
