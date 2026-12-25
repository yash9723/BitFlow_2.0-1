"use client";
/** components/home/LineBox.tsx — the line itself: type in it, or tap an operator. Used on the first screen and in the bar that stays. */
import { useLine } from "@/components/home/line";
import { MAX_CHARS, TAPS, lineOf } from "@/lib/home/line";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const SAYS: Record<string, string> = { "^": "XOR", "&": "AND", "|": "OR", "+": "plus", "-": "minus" };

export default function LineBox({ id, small = false }: { id: string; /** One row, for the bar. */ small?: boolean }) {
  const { text, setText, problem, tap } = useLine();
  return (
    <div className={small ? "flex flex-wrap items-center gap-x-5 gap-y-2 sm:gap-x-8" : ""}>
      <div className={`no-ligatures flex items-baseline font-mono ${small ? "text-[16px] sm:text-[18px]" : "text-[20px] sm:text-[30px]"}`}>
        <label htmlFor={id} className={`shrink-0 text-ghost ${small ? "max-sm:sr-only" : ""}`}>out &lt;=&nbsp;</label>
        <input id={id} value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_CHARS + 20} aria-label={small ? "The same line, in the bar" : "The line of Verilog"} spellCheck={false} autoComplete="off" autoCapitalize="off" aria-invalid={!!problem} aria-describedby={`${id}-says`}
          style={{ width: `${Math.max(11, Math.min(34, text.length))}ch` }} className={`min-w-0 max-w-full border-b-2 bg-transparent pb-1 text-bright caret-phosphor outline-none ${problem ? "border-pink-400" : "border-phosphor-dim focus:border-phosphor"}`} />
        <span aria-hidden className={`text-ghost ${small ? "max-sm:hidden" : ""}`}>;</span>
      </div>
      <div className={`flex flex-wrap items-center ${small ? "gap-1 sm:gap-2" : "mt-5 gap-2"}`} role="group" aria-label={small ? "Swap the operator, in the bar" : "Swap the operator between x and y"}>
        {TAPS.map((op) => (
          <button key={op} type="button" aria-pressed={tap === op} aria-label={small ? SAYS[op] : `x ${SAYS[op]} y`} onClick={() => setText(lineOf(op))}
            className={`grid place-items-center rounded-md border font-mono ${small ? "h-9 w-9 text-[17px]" : "h-11 w-11 text-[20px]"} transition-colors ${FOCUS} ${tap === op ? "border-phosphor bg-phosphor font-semibold text-void" : "border-rim bg-shaft text-pale hover:border-phosphor hover:text-bright"}`}>{op}</button>
        ))}
        <p id={`${id}-says`} role="status" className={`min-w-0 text-small ${small && !problem ? "hidden" : ""} sm:ml-2 ${problem ? "text-[#ff8fb5]" : "text-ghost"}`}>{problem ?? "Swap it, or type your own"}</p>
      </div>
    </div>
  );
}
