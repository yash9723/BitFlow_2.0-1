/** app/wave/page.tsx — Wave of the Day (components/wave). Public. */
import WavePage from "@/components/wave/WavePage";
import { pageMeta } from "@/lib/site";
import { today } from "@/lib/wave/puzzles";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/wave", "Wave of the Day", "A two-minute puzzle for people who read waveforms. See the inputs and the output, and write the one line of Verilog that connects them. Six tries, a new one every day.", "/share/wave");
export default function TodaysWave() { return <WavePage n={today()} />; }
