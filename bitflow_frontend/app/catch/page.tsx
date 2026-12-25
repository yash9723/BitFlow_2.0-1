/** app/catch/page.tsx — Catch the AI, this week's (components/catch). Public. */
import CatchPage from "@/components/catch/CatchPage";
import { latest } from "@/lib/catch/list";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = pageMeta("/catch", "Catch the AI: find the bug in its Verilog", "An AI wrote this Verilog. It builds, it passes the obvious test, and it's wrong. Set the inputs, watch what it does, and point at the mistake. A new one every Monday.", "/share/catch");
export default function ThisWeeks() { return <CatchPage n={latest()} />; }
