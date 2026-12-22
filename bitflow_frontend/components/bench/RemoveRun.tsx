"use client";
/** components/bench/RemoveRun.tsx — staff: take a run off BitFlow Bench's board. Its owner can't enter the same model again. */
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RemoveRun({ id, model }: { id: string; model: string }) {
  const [failed, setFailed] = useState(false), router = useRouter();
  const go = async () => {
    if (!window.confirm(`Take ${model} off the board?`)) return;
    const r = await fetch(`/api/bench/runs/${id}`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) router.refresh(); else setFailed(true);
  };
  return <button type="button" onClick={go} className="text-[13px] text-warn hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-warn">{failed ? "Didn't work, try again" : "Take off"}</button>;
}
