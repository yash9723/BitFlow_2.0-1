/**
 * components/SharedDesignView.tsx — a shared design, read-only: the body of /s/[id] and of a repo page
 * /u/[username]/[repo] (lib/repo.ts). A repo adds its description, topics, stars and README.md. Anyone can fork
 * it into their projects; a shared circuit opens in the circuit editor, and a shared bench runs right on the page. The owner can rename it, list it on
 * /explore and publish it as a repo; Verilog designs can be embedded (/embed/[id]). Under-18s appear as
 * "Student xxxx". Who may see it at all is decided by the page (lib/repo-server.ts).
 */

import Link from "next/link";
import UserLink from "@/components/UserLink";
import { prisma } from "@/lib/prisma";
import Avatar from "@/components/Avatar";
import ForkButton from "@/components/ForkButton";
import Readme from "@/components/Readme";
import RepoComments from "@/components/RepoComments";
import ReportButton from "@/components/ReportButton";
import ShareControls from "@/components/ShareControls";
import SiteHeader from "@/components/SiteHeader";
import StarButton from "@/components/StarButton";
import ShareButtons from "@/components/ShareButtons";
import OpenSharedCircuit from "@/components/studio/OpenSharedCircuit";
import LabBench from "@/components/lab/LabBench";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { isRepo, ownerShown, parseTopics, readmeOf, repoPath, slugify } from "@/lib/repo";
import { fileNames, parseFiles, runsInBrowser } from "@/lib/share";
import { visibility } from "@/lib/repo-server";
import { generateVerilog } from "@/lib/studio/circuit";
import { parseCircuit } from "@/lib/studio/circuit-json";
import { parseBench } from "@/lib/lab/bench";

export const OWNER_SELECT = { select: { id: true, username: true, avatar: true, publicProfile: true, bannedAt: true, indexable: true, ...PRIVACY_SELECT } } as const;
export const SHARE_SELECT = {
  id: true, title: true, designCode: true, testbenchCode: true, files: true, kind: true, designLang: true, tbLang: true,
  public: true, forkOf: true, forks: true, createdAt: true, updatedAt: true,
  slug: true, description: true, topics: true, stars: true, publishedAt: true, owner: OWNER_SELECT,
} as const;

type Owner = { id: string; username: string; avatar: string | null; publicProfile: boolean; bannedAt: Date | null; birthYear: number | null; birthMonth: number | null; guardianStatus: string };
type Share = {
  id: string; title: string; designCode: string; testbenchCode: string; files: string | null; kind: string; designLang: string; tbLang: string;
  public: boolean; forkOf: string | null; forks: number; createdAt: Date; updatedAt: Date;
  slug: string | null; description: string | null; topics: string | null; stars: number; publishedAt: Date | null; owner: Owner;
};

/** Where a share lives: its repo page when it's a published repo whose owner is shown, otherwise /s/<id>. */
export const shareHref = (s: { id: string; public: boolean; slug: string | null; publishedAt: Date | null; owner: Owner }) =>
  isRepo(s) && ownerShown(s.owner) ? repoPath(s.owner.username, s.slug!) : `/s/${s.id}`;

function Code({ name, code }: { name: string; code: string }) {
  return (
    <section className="min-w-0">
      <div className="text-[11px] font-mono text-ghost mb-1">{name}</div>
      <pre className="overflow-auto max-h-[60vh] rounded-lg border border-rim bg-shaft p-3 text-[12px] leading-relaxed text-pale font-mono">
        {code || "// (empty)"}
      </pre>
    </section>
  );
}

const LANG: Record<string, string> = { verilog: "Verilog", vhdl: "VHDL", python: "cocotb (Python)" };

export default async function SharedDesignView({ s, me, notice }: { s: Share; me: { id: string } | null; notice?: string }) {
  const files = parseFiles(s.files);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const repo = isRepo(s) && ownerShown(s.owner);
  const topics = parseTopics(s.topics);
  const readme = repo ? readmeOf(files) : null;
  const edited = day(s.updatedAt) !== day(s.createdAt) ? ` · updated ${day(s.updatedAt)}` : "";
  const name = publicName(s.owner, me?.id);
  const found = s.forkOf
    ? await prisma.sharedDesign.findUnique({ where: { id: s.forkOf }, select: { id: true, title: true, public: true, slug: true, publishedAt: true, owner: OWNER_SELECT } })
    : null;
  // A hidden original (banned owner, reported) isn't named.
  const parent = found && (await visibility("design", found.id, found.owner, me)) !== "hidden" ? found : null;
  const isOwner = me?.id === s.owner.id;
  const starred = repo && me ? !!(await prisma.star.findUnique({ where: { userId_kind_ref: { userId: me.id, kind: "repo", ref: s.id } }, select: { userId: true } })) : false;
  const circuit = s.kind === "circuit" ? parseCircuit(s.designCode) : null;
  const bench = s.kind === "bench" ? parseBench(s.designCode) : null;
  let verilog = "";
  if (circuit && typeof circuit !== "string") { try { verilog = generateVerilog(circuit); } catch { /* still openable: the editor reports what's wrong */ } }
  const names = fileNames(s.designLang, s.tbLang);

  const kindLine = s.kind === "circuit"
    ? "Shared circuit"
    : s.kind === "bench" ? "Shared bench"
    : `${repo ? "Repo" : "Shared design"} · ${LANG[s.designLang] ?? s.designLang}${s.tbLang !== s.designLang ? ` + ${LANG[s.tbLang] ?? s.tbLang} testbench` : ""}`;

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {notice && <p className="rounded-lg border border-danger/40 bg-danger/5 px-3 py-2 text-[12px] text-danger">{notice}</p>}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="text-[10px] uppercase tracking-[0.18em] text-phosphor">{kindLine}</div>
            <h1 className="font-serif text-3xl break-words">
              {repo && <><UserLink username={s.owner.username} className="text-dim hover:text-phosphor" /><span className="text-dim"> / </span></>}
              {s.title}
            </h1>
            {repo && s.description && <p className="text-[13px] text-pale">{s.description}</p>}
            <p className="text-[12px] text-dim flex flex-wrap items-center gap-1.5">
              <Avatar value={encodeAvatar(avatarFor(s.owner, me?.id))} seed={s.owner.username} size={16} />
              {repo ? <UserLink username={s.owner.username} className="hover:text-phosphor">{name}</UserLink> : <span>by {name}</span>}
              <span>· {day(repo ? s.publishedAt! : s.createdAt)}{edited}</span>
              {typeof circuit === "object" && circuit && <span>· {circuit.parts.length} parts</span>}
              {typeof bench === "object" && bench && <span>· {bench.parts.length} {bench.parts.length === 1 ? "part" : "parts"} on the bench</span>}
              {s.forks > 0 && <span>· forked {s.forks} {s.forks === 1 ? "time" : "times"}</span>}
            </p>
            {topics.length > 0 && repo && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {topics.map((t) => <Link key={t} href={`/explore?topic=${t}`} className="px-2 py-0.5 rounded-full border border-phosphor/30 text-[10px] font-mono text-phosphor hover:bg-phosphor/10">{t}</Link>)}
              </div>
            )}
            {parent && (
              <p className="text-[12px] text-dim">
                Forked from <Link href={shareHref(parent)} className="text-phosphor hover:underline">{parent.title}</Link> by {publicName(parent.owner, me?.id)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ShareControls id={s.id} title={s.title} isOwner={isOwner} isPublic={s.public} embeddable={s.kind === "sandbox" && runsInBrowser(s)}
                           repo={isOwner ? { owner: s.owner.username, slug: s.slug ?? slugify(s.title), description: s.description ?? "",
                                             topics: topics.join(" "), published: isRepo(s) } : null} />
            {repo && <StarButton kind="repo" refId={s.id} starred={starred} count={s.stars} signedIn={!!me} next={repoPath(s.owner.username, s.slug!)} />}
            {repo && <ShareButtons path={repoPath(s.owner.username, s.slug!)} text={`${s.owner.username}/${s.slug} on BitFlow`} />}
            {s.kind === "circuit"
              ? typeof circuit !== "string" && <OpenSharedCircuit json={s.designCode} />
              : s.kind === "bench" ? null : <ForkButton shareId={s.id} designCode={s.designCode} testbenchCode={s.testbenchCode} files={files}
                            designLanguage={s.designLang} testbenchLanguage={s.tbLang} />}
            {me && !isOwner && <ReportButton kind="design" refId={s.id} />}
          </div>
        </div>
        {readme && (
          <section className="rounded-lg border border-rim bg-pit p-4">
            <div className="text-[11px] font-mono text-ghost mb-2">README.md</div>
            <Readme md={readme} />
          </section>
        )}
        {s.kind === "bench"
          ? typeof bench === "string" ? <p className="text-[13px] text-danger">{bench}</p> : <LabBench shared={s.designCode} />
          : s.kind === "circuit"
          ? typeof circuit === "string" ? <p className="text-[13px] text-danger">{circuit}</p> : <Code name={`${circuit!.module}.v`} code={verilog} />
          : (
            <div className="grid lg:grid-cols-2 gap-4">
              <Code name={names.design} code={s.designCode} />
              <Code name={names.testbench} code={s.testbenchCode} />
              {files.filter((f) => !readme || f.name.toLowerCase() !== "readme.md").map((f) => <Code key={f.name} name={f.name} code={f.content} />)}
            </div>
          )}
        {repo && <RepoComments shareId={s.id} />}
        <p className="text-[12px] text-dim">
          More shared designs on <Link href="/explore" className="text-phosphor hover:underline">Explore</Link>.
        </p>
      </main>
    </div>
  );
}
