/** app/wave/[n]/page.tsx — an earlier Wave of the Day. Tomorrow's doesn't exist yet. */
import { notFound } from "next/navigation";
import WavePage from "@/components/wave/WavePage";
import { isOut } from "@/lib/wave/puzzles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Wave of the Day", robots: { index: false } };
export default function EarlierWave({ params }: { params: { n: string } }) {
  const n = /^\d{1,5}$/.test(params.n) ? Number(params.n) : 0;
  if (!isOut(n)) notFound();
  return <WavePage n={n} />;
}
