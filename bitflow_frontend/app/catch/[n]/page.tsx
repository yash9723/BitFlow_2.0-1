/** app/catch/[n]/page.tsx — an earlier Catch the AI (components/catch). Public. */
import { notFound } from "next/navigation";
import CatchPage from "@/components/catch/CatchPage";
import { isOut, view } from "@/lib/catch/list";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
const read = (n: string) => (/^\d{1,4}$/.test(n) && isOut(Number(n)) ? Number(n) : null);
export function generateMetadata({ params }: { params: { n: string } }) {
  const n = read(params.n); if (!n) return {};
  return pageMeta(`/catch/${n}`, `Catch the AI, number ${n}: ${view(n).title}`, "An AI wrote this Verilog. It builds, it passes the obvious test, and it's wrong. Find the inputs that show it.", "/share/catch");
}
export default function Earlier({ params }: { params: { n: string } }) { const n = read(params.n); if (!n) notFound(); return <CatchPage n={n} />; }
