"use client";
/** components/live/LiveCode.tsx — a plain box for Verilog with coloured words behind it. The Sandbox's editor is far heavier, and this page has to open fast. Tab moves on, so nobody gets stuck in it. */
import { useMemo, useRef } from "react";

const WORDS = /(\/\/.*)|\b(module|endmodule|input|output|inout|reg|wire|logic|integer|parameter|localparam|always|always_ff|always_comb|assign|if|else|begin|end|for|posedge|negedge|case|casez|default|endcase|function|endfunction|generate|endgenerate|signed)\b|(\d*'s?[bdhoBDHO][0-9a-fA-F_xz]+|\b\d+\b)/g;
function colour(line: string) {
  const out: React.ReactNode[] = []; let at = 0;
  for (const m of line.matchAll(WORDS)) { if (m.index! > at) out.push(line.slice(at, m.index)); out.push(<span key={m.index} className={m[1] ? "text-ghost" : m[2] ? "text-info" : "text-warn"}>{m[0]}</span>); at = m.index! + m[0].length; }
  out.push(line.slice(at)); return out;
}

export default function LiveCode({ code, onChange, onFocus, readOnly, wrong }: { code: string; onFocus: () => void; onChange: (code: string) => void; readOnly: boolean; /** The line with a mistake, from 1. */ wrong: number | null }) {
  const back = useRef<HTMLPreElement>(null), lines = useMemo(() => code.split("\n").map(colour), [code]);
  const font = "no-ligatures whitespace-pre px-4 py-3 font-mono text-[14px] leading-[1.65] md:text-[15px] [tab-size:2]";
  return (
    <div className={`relative h-full min-h-[300px] overflow-hidden rounded-lg border bg-shaft focus-within:border-phosphor ${wrong ? "border-danger/60" : "border-rim"}`}>
      <pre ref={back} aria-hidden className={`pointer-events-none absolute inset-0 m-0 overflow-hidden text-bright ${font}`}>{lines.map((l, i) => <div key={i} className={wrong === i + 1 ? "-mx-4 bg-danger/20 px-4" : undefined}>{l}{String.fromCharCode(0x200b)}</div>)}</pre>
      <textarea aria-label="Your Verilog" value={code} readOnly={readOnly} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off" maxLength={20_000} onFocus={onFocus}
                onChange={(e) => onChange(e.target.value)} onScroll={(e) => { if (back.current) { back.current.scrollTop = e.currentTarget.scrollTop; back.current.scrollLeft = e.currentTarget.scrollLeft; } }}
                className={`absolute inset-0 h-full w-full resize-none overflow-auto border-0 bg-transparent text-transparent caret-phosphor outline-none selection:bg-phosphor/30 ${font}`} />
    </div>
  );
}
