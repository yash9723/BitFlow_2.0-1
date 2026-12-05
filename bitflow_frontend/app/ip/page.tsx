/**
 * app/ip/page.tsx — the verified IP library (lib/ip.ts): every block passed its own checks on BitFlow's servers
 * before it was published, and its badges say what those checks showed. Public.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SiteHeader from "@/components/SiteHeader";
import IpBadges from "@/components/IpBadges";
import { compareSemver, type Badge } from "@/lib/ip";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Verified IP library",
  description: "Reusable Verilog blocks (FIFOs, synchronisers and more), each version checked on BitFlow: testbenches, lint, clock-domain crossings and synthesis.",
};

const parse = <T,>(s: string | null, d: T): T => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

export default async function IpLibraryPage({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q ?? "").trim().toLowerCase().slice(0, 60);
  const pkgs = await prisma.ipPackage.findMany({
    where: { owner: { bannedAt: null }, ...(q ? { OR: [{ name: { contains: q } }, { description: { contains: q } }] } : {}) },
    orderBy: { updatedAt: "desc" }, take: 100,
    select: { name: true, description: true, license: true, versions: { where: { yankedAt: null }, select: { version: true, badges: true } } },
  });
  const blocks = pkgs.flatMap((p) => {
    const latest = [...p.versions].sort((a, b) => compareSemver(b.version, a.version))[0];
    return latest ? [{ ...p, latest: latest.version, badges: parse<Badge[]>(latest.badges, []) }] : [];
  });

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="font-serif text-3xl">Verified IP library</h1>
          <p className="text-[13px] text-ghost mt-2 max-w-3xl">
            Reusable hardware blocks. A version is published only after its testbenches, lint, clock-domain-crossing check
            and synthesis pass on BitFlow&apos;s servers, and the badges come from that run, not from the author.
            Publish your own with the CLI (<Link href="/tokens" className="text-info hover:underline">tokens and the CLI</Link>).
          </p>
        </div>
        <form className="flex gap-2" action="/ip">
          <input name="q" defaultValue={q} placeholder="Search, e.g. fifo" aria-label="Search the library"
                 className="w-72 rounded border border-rim bg-void px-2 py-1 text-[13px] text-bright" />
          <button className="px-3 py-1 rounded-lg border border-rim text-[12px] text-pale hover:text-bright">Search</button>
        </form>
        {blocks.length === 0 && <p className="text-[13px] text-ghost">{q ? "Nothing matches." : "No blocks yet."}</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {blocks.map((b) => (
            <li key={b.name} className="border border-rim rounded-xl bg-pit p-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <Link href={`/ip/${b.name}`} className="font-mono text-[15px] text-info hover:underline">{b.name}</Link>
                <span className="font-mono text-[11px] text-dim">{b.latest} · {b.license}</span>
              </div>
              <p className="text-[12px] text-ghost">{b.description}</p>
              <IpBadges badges={b.badges} />
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
