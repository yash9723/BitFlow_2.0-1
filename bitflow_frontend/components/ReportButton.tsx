"use client";
/**
 * components/ReportButton.tsx — "Report" on a repo, shared design or profile (POST /api/report). Three open
 * reports hide it until an admin reviews it (lib/repo.ts).
 */
import { useState } from "react";

export default function ReportButton({ kind, refId }: { kind: "design" | "user" | "tile"; refId: string }) {
  const [done, setDone] = useState(false);
  const report = async () => {
    const reason = window.prompt("What's wrong with it? (spam, offensive, copied work, profile photo...)");
    if (reason === null) return;
    const res = await fetch("/api/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref: refId, reason }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return window.alert(data.error ?? `Couldn't send the report (${res.status}).`);
    setDone(true);
  };
  return (
    <button onClick={report} disabled={done} className="text-[11px] font-mono text-dim hover:text-danger disabled:opacity-60">
      {done ? "Reported. Thanks." : "Report"}
    </button>
  );
}
