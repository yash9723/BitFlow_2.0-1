"use client";
/** components/guide/CopyCode.tsx — a step's code or command, with a button that copies it. */
import { useState } from "react";

export default function CopyCode({ code, title }: { code: string; title?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      {title && <p className="mb-1.5 font-mono text-[13px] text-ghost">{title}</p>}
      <div className="flex items-start gap-2 rounded-lg border border-rim bg-shaft p-3">
      <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-[13px] leading-relaxed text-bright">{code}</pre>
      <button type="button" onClick={() => navigator.clipboard?.writeText(code).then(() => setDone(true), () => {})} className="shrink-0 rounded-md border border-rim px-2 py-1 text-[13px] text-pale hover:border-ghost hover:text-bright">{done ? "Copied" : "Copy"}</button>
      </div>
    </div>
  );
}
