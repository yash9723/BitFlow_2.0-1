/** components/wave/WavePage.tsx — the page around one wave (app/wave): today's, or an earlier one. Server side: only what a player may see goes in. */
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser } from "@/lib/auth-utils";
import { answer, dayOf, puzzle, today } from "@/lib/wave/puzzles";
import WaveLab from "./WaveLab";

export default async function WavePage({ n }: { n: number }) {
  const user = await getSessionUser(), p = puzzle(n), current = today(), told = n < current ? n : n - 1, text = answer(told);
  return (
    <main className="relative min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
        <h1 className="font-serif text-[38px] leading-tight">Wave of the Day</h1>
        <p className="mt-1 text-[14px] text-ghost">Wave {n}, {new Date(p.day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</p>
        <WaveLab key={n} p={p} current={current} yesterday={text ? { n: told, answer: text } : null} next={`${dayOf(current + 1)}T00:00:00Z`} signedIn={!!user} />
      </div>
      <SiteFooter />
    </main>
  );
}
