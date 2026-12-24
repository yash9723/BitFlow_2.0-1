/** app/wave/[n]/page.tsx — an earlier Wave of the Day. Tomorrow's doesn't exist yet. */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WavePage from "@/components/wave/WavePage";
import { pageMeta } from "@/lib/site";
import { isOut } from "@/lib/wave/puzzles";

export const dynamic = "force-dynamic";
export const generateMetadata = ({ params }: { params: { n: string } }): Metadata => ({ ...pageMeta(`/wave/${encodeURIComponent(params.n)}`, "Wave of the Day", "See the inputs and part of the output, and write the one line of Verilog that connects them. Six tries.", `/share/wave/${encodeURIComponent(params.n)}`), robots: { index: false } });
export default function EarlierWave({ params }: { params: { n: string } }) {
  const n = /^\d{1,5}$/.test(params.n) ? Number(params.n) : 0;
  if (!isOut(n)) notFound();
  return <WavePage n={n} />;
}
