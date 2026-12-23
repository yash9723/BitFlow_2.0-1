/**
 * components/ProjectCard.tsx — one listed design or repo (lib/search-server.ts searchProjects) as a card: used by
 * /explore and /search?tab=projects. The whole card opens it; topic chips and the owner's name are their own links.
 * Under-18 owners appear as "Student xxxx" with the default avatar (lib/privacy.ts), and their name isn't a link.
 */
import Link from "next/link";
import Avatar from "@/components/Avatar";
import UserLink from "@/components/UserLink";
import { shareHref } from "@/components/SharedDesignView";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import { publicName } from "@/lib/privacy";
import { isRepo, ownerShown, parseTopics } from "@/lib/repo";
import type { searchProjects } from "@/lib/search-server";

const LANG: Record<string, string> = { verilog: "Verilog", vhdl: "VHDL" };
export type Project = Awaited<ReturnType<typeof searchProjects>>["items"][number];

export default function ProjectCard({ d, viewerId, topicHref }: { d: Project; viewerId?: string | null; topicHref: (t: string) => string }) {
  const repo = isRepo(d) && ownerShown(d.owner);
  const topics = repo ? parseTopics(d.topics) : [];
  const name = publicName(d.owner, viewerId);
  return (
    <li className="relative h-full rounded-lg border border-rim bg-shaft p-4 hover:border-phosphor/50 transition-colors">
      <div className="text-[10px] uppercase tracking-[0.14em] text-phosphor">
        {repo ? "Repo · " : ""}{d.kind === "circuit" ? "Circuit" : d.kind === "bench" ? "Bench" : (LANG[d.designLang] ?? d.designLang) + (d.tbLang === "python" ? " · cocotb" : "")}
      </div>
      <Link href={shareHref(d)} className="mt-1 block font-semibold break-words after:absolute after:inset-0">{repo ? `${d.owner.username}/${d.slug}` : d.title}</Link>
      {repo && d.description && <p className="mt-1 text-[11.5px] text-ghost line-clamp-2">{d.description}</p>}
      {topics.length > 0 && (
        <div className="relative z-10 mt-2 flex flex-wrap gap-1">
          {topics.map((t) => <Link key={t} href={topicHref(t)} className="px-1.5 py-0.5 rounded-full border border-phosphor/30 text-[9.5px] font-mono text-phosphor hover:bg-phosphor/10">{t}</Link>)}
        </div>
      )}
      <div className="mt-2 text-[11px] text-dim font-mono flex items-center gap-1.5">
        <Avatar value={encodeAvatar(avatarFor(d.owner, viewerId))} seed={d.owner.username} size={16} />
        {ownerShown(d.owner) ? <UserLink username={d.owner.username} className="relative z-10 hover:text-pale">{name}</UserLink> : name}
        <span>· {d.updatedAt.toISOString().slice(0, 10)}{repo && d.stars > 0 ? ` · ★ ${d.stars}` : ""}{d.forks > 0 ? ` · ${d.forks} ${d.forks === 1 ? "fork" : "forks"}` : ""}</span>
      </div>
    </li>
  );
}
