/**
 * app/ip/[name]/page.tsx — one block in the verified IP library (lib/ip.ts): its badges, interface, README, files
 * and versions, how to add it with the CLI, and "Add to a project". Public. ?v=x.y.z shows another version.
 */
import { isStaff } from "@/lib/admin-rules";
import type { Metadata } from "next";
import Link from "next/link";
import UserLink from "@/components/UserLink";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import SiteHeader from "@/components/SiteHeader";
import IpBadges from "@/components/IpBadges";
import IpImport from "@/components/IpImport";
import StarButton from "@/components/StarButton";
import { getSessionUser } from "@/lib/auth-utils";
import { compareSemver, type Badge } from "@/lib/ip";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { ownerShown } from "@/lib/repo";
import { CLI } from "@/lib/site";
import type { ModuleInfo } from "@/lib/studio/tbgen";

export const dynamic = "force-dynamic";

type Props = { params: { name: string }; searchParams: { v?: string } };
const parse = <T,>(s: string | null, d: T): T => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

async function load(name: string) {
  return prisma.ipPackage.findUnique({
    where: { name },
    select: { name: true, description: true, license: true, stars: true, removedAt: true, removedReason: true, owner: { select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } },
              versions: { select: { version: true, createdAt: true, yankedAt: true, readme: true, top: true, badges: true, files: true, manifest: true } } },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load(params.name);
  return p && !p.owner.bannedAt && !p.removedAt ? { title: `${p.name}: verified IP`, description: p.description } : { title: "Block not found", robots: { index: false } };
}

export default async function IpBlockPage({ params, searchParams }: Props) {
  const p = await load(params.name);
  const me = await getSessionUser();
  // A ban or a staff takedown hides a block; its owner and staff still see a taken-down one, with the reason.
  if (!p || p.owner.bannedAt || (p.removedAt && !isStaff(me?.role) && me?.id !== p.owner.id)) notFound();
  const versions = [...p.versions].sort((a, b) => compareSemver(b.version, a.version));
  const v = searchParams.v ? versions.find((x) => x.version === searchParams.v) : versions.find((x) => !x.yankedAt) ?? versions[0];
  if (!v) notFound();
  const top = parse<ModuleInfo | null>(v.top, null);
  const files = parse<Record<string, string>>(v.files, {});
  const starred = me ? !!(await prisma.star.findUnique({ where: { userId_kind_ref: { userId: me.id, kind: "ip", ref: p.name } }, select: { userId: true } })) : false;
  const sources = new Set(parse<{ sources: string[] }>(v.manifest, { sources: [] }).sources);

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link href="/ip" className="text-[11px] text-dim hover:text-ghost">← IP library</Link>
        <div className="space-y-2">
          <h1 className="font-mono text-3xl">{p.name} <span className="text-[16px] text-ghost">{v.version}</span></h1>
          {p.removedAt && <p role="status" className="text-[12px] text-danger">Removed by moderators{p.removedReason ? `: ${p.removedReason}` : ""}. Only you and staff can see it.</p>}
          {v.yankedAt && <p className="text-[12px] text-danger">This version was withdrawn by its author.</p>}
          <p className="text-[13px] text-pale">{p.description}</p>
          <p className="text-[12px] text-ghost">
            {p.license} · by {ownerShown(p.owner) ? <UserLink username={p.owner.username} className="text-info hover:underline" /> : publicName(p.owner)}
            {" "}· published {v.createdAt.toISOString().slice(0, 10)}
          </p>
          <IpBadges badges={parse<Badge[]>(v.badges, [])} />
          <StarButton kind="ip" refId={p.name} starred={starred} count={p.stars} signedIn={!!me} next={`/ip/${p.name}`} />
        </div>

        <section className="border border-rim rounded-xl bg-pit p-4 space-y-2">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">Use it</h2>
          <pre className="bg-void border border-rim rounded p-2 text-[12px] font-mono text-pale overflow-x-auto">{`${CLI} add ${p.name}@${v.version}`}</pre>
          <IpImport name={p.name} version={v.version} />
        </section>

        {top && (
          <section className="space-y-2">
            <h2 className="text-[11px] uppercase tracking-wider text-ghost">Interface: module {top.name}</h2>
            <table className="text-[12px] font-mono">
              <tbody>
                {top.params.map((x) => <tr key={`p-${x.name}`}><td className="pr-4 text-dim">parameter</td><td className="pr-4 text-pale">{x.name}</td><td className="text-ghost">= {x.value}</td></tr>)}
                {top.ports.map((x) => <tr key={x.name}><td className="pr-4 text-dim">{x.dir}</td><td className="pr-4 text-pale">{x.name}</td><td className="text-ghost">{x.range ?? ""}</td></tr>)}
              </tbody>
            </table>
          </section>
        )}

        {v.readme && <pre className="whitespace-pre-wrap text-[13px] text-pale border border-rim rounded-xl bg-pit p-4">{v.readme}</pre>}

        <section className="space-y-2">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">Files</h2>
          {Object.entries(files).map(([path, text]) => (
            <details key={path} className="border border-rim rounded-lg bg-pit">
              <summary className="cursor-pointer px-3 py-1.5 font-mono text-[12px] text-pale">{path} <span className="text-dim">{sources.has(path) ? "source" : "test"} · {text.split("\n").length} lines</span></summary>
              <pre className="px-3 pb-3 overflow-x-auto text-[12px] font-mono text-ghost">{text}</pre>
            </details>
          ))}
        </section>

        <section className="space-y-1">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">Versions</h2>
          <ul className="text-[12px] font-mono space-y-0.5">
            {versions.map((x) => (
              <li key={x.version}>
                <Link href={`/ip/${p.name}?v=${x.version}`} className={x.version === v.version ? "text-bright" : "text-info hover:underline"}>{x.version}</Link>
                <span className="text-dim"> {x.createdAt.toISOString().slice(0, 10)}{x.yankedAt ? " · withdrawn" : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
