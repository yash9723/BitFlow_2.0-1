"use client";
/** components/core/CreateKitClass.tsx — makes a class with the CPU lab's six assignments (POST /api/classes { kit }), then opens it. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KIT_NAME } from "@/lib/core/kit";

/** Next Monday, as <input type="date"> writes it. */
function nextMonday(): string {
  const d = new Date();
  d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function CreateKitClass({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(KIT_NAME), [start, setStart] = useState(nextMonday), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const go = "rounded-md bg-phosphor px-4 py-2.5 text-[15px] font-semibold text-void transition-colors hover:bg-phosphor/85 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
  const input = "mt-1.5 block w-full rounded-md border border-rim bg-pit px-3 py-2.5 text-[15px] text-bright focus:border-phosphor focus:outline-none";
  if (!signedIn) return <Link href="/login?next=/core/teach" className={`${go} inline-block`}>Sign in to create the class</Link>;
  return (
    <form className="max-w-xl" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      const r = await fetch("/api/classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, kit: "core", start: new Date(`${start}T00:00`).toISOString() }) }).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (r?.ok) return router.push(`/classes/${d.classroom.id}`);
      setBusy(false); setError(d?.error ?? "No answer. Check your connection and try again.");
    }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
        <label className="text-[14px] text-pale">Class name<input className={input} value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-[14px] text-pale">First day<input type="date" className={input} value={start} required onChange={(e) => setStart(e.target.value)} /></label>
      </div>
      <button className={`${go} mt-4`} disabled={busy}>{busy ? "Creating…" : "Create this class"}</button>
      {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
    </form>
  );
}
