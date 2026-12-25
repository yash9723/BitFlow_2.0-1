"use client";
/** components/lab/BenchPage.tsx — the Bench, or with ?line=… (the landing page's line) a bench made from it. Opened like a shared one, so it never touches the draft someone left here. */
import { useEffect, useState } from "react";
import LabBench from "@/components/lab/LabBench";
import { benchOf } from "@/lib/home/bench";

export default function BenchPage() {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => { const b = benchOf(new URLSearchParams(window.location.search).get("line") ?? ""); if (b) setLine(JSON.stringify(b)); }, []);
  return <LabBench key={line ? "line" : "own"} shared={line ?? undefined} />;
}
