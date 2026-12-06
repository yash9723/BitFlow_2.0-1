/**
 * app/u/[username]/solved/[slug]/[key]/page.tsx — "Solved X in N tries": the page a solve is shared as (lib/share-cards.ts).
 * Never indexed: it's a share card, not content.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/Avatar";
import ShareButtons from "@/components/ShareButtons";
import { SITE_NAME } from "@/lib/site";
import { solvedCard } from "@/lib/share-cards";

export const dynamic = "force-dynamic";

type Props = { params: { username: string; slug: string; key: string } };

const triesText = (n: number | null) => (n === null ? "" : n === 1 ? " on the first try" : ` in ${n} tries`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await solvedCard(params.username, params.slug, params.key);
  if (!c) return { title: "Not found", robots: { index: false } };
  return {
    title: `${c.username} solved ${c.title}`,
    description: `${c.username} solved "${c.title}" (${c.difficulty})${triesText(c.tries)} on ${SITE_NAME}.`,
    robots: { index: false },
  };
}

export default async function SolvedPage({ params }: Props) {
  const c = await solvedCard(params.username, params.slug, params.key);
  if (!c) notFound();
  return (
    <main className="min-h-screen bg-void text-bright flex flex-col items-center justify-center px-4 py-10 font-mono">
      <article className="w-full max-w-lg rounded-xl border border-phosphor/40 bg-surface p-8 text-center space-y-4">
        <Link href={`/u/${c.username}`} className="inline-flex flex-col items-center gap-2 hover:opacity-90">
          <Avatar value={c.avatar} seed={c.username} size={72} label={c.username} />
          <span className="text-pale">{c.username}</span>
        </Link>
        <div className="text-[11px] tracking-[0.3em] text-phosphor">SOLVED</div>
        <h1 className="text-2xl font-bold">{c.title}</h1>
        <p className="text-ghost text-sm">{c.difficulty}{c.tries !== null && <> ·{triesText(c.tries)}</>} · graded against hidden tests</p>
      </article>
      <div className="w-full max-w-lg mt-6 space-y-4">
        <ShareButtons className="justify-center" path={`/u/${c.username}/solved/${params.slug}/${params.key}`}
                      text={`${c.username} solved "${c.title}"${triesText(c.tries)} on ${SITE_NAME}`} />
        <p className="text-center text-[12px]">
          <Link href={c.href} className="text-phosphor hover:underline">Try this problem</Link>
        </p>
      </div>
    </main>
  );
}
