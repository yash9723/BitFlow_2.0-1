"use client";
/** components/analog/Drawing.tsx — the same circuit as engineers draw it, with the voltages it settles at. Choosing a transistor here chooses it on the chip. */
import type { Circuit, Result } from "@/lib/analog/circuits";

type P = [number, number]; interface Mos { id: string; at: P; kind: "n" | "p"; /** Its gate is on the right. */ flip?: boolean }
interface Plan { box: P; mos: Mos[]; wires: string; dots: P[]; words: [text: string, x: number, y: number, anchor?: "start" | "end" | "middle"][]; volts: [net: string, x: number, y: number, anchor?: "start" | "end"][] }
const PLANS: Record<string, Plan> = {
  mirror: { box: [420, 250], mos: [{ id: "M1", at: [130, 150], kind: "n", flip: true }, { id: "M2", at: [290, 150], kind: "n" }], wires: "M130 120V58 M290 120V58 M130 180V214H290V180 M210 214V228 M172 150H248 M130 88H210V150", dots: [[130, 88], [210, 150], [210, 214]], words: [["10 µA in", 130, 46, "middle"], ["the copy", 290, 46, "middle"], ["ground", 222, 236]], volts: [["g", 222, 142, "start"]] },
  clock: { box: [560, 250], mos: [0, 1, 2, 3, 4].flatMap((i): Mos[] => [{ id: `P${i + 1}`, at: [92 + i * 98, 84], kind: "p" }, { id: `N${i + 1}`, at: [92 + i * 98, 164], kind: "n" }]), wires: `M60 34H516 M60 214H516 ${[0, 1, 2, 3, 4].map((i) => { const x = 92 + i * 98; return `M${x} 54V34 M${x} 114V134 M${x} 194V214 M${x - 42} 84V164 M${x} 124H${x + 56}${i < 4 ? "" : "V240H22V124H50"}`; }).join(" ")}`, dots: [0, 1, 2, 3, 4].flatMap((i): P[] => [[92 + i * 98, 124], [50 + i * 98, 124]]), words: [["1.8 V", 520, 38], ["ground", 520, 218]], volts: [] },
  amplifier: { box: [480, 350], mos: [{ id: "M3", at: [170, 78], kind: "p", flip: true }, { id: "M4", at: [330, 78], kind: "p" }, { id: "M1", at: [170, 172], kind: "n" }, { id: "M2", at: [330, 172], kind: "n", flip: true }, { id: "M5", at: [250, 268], kind: "n" }, { id: "M6", at: [92, 268], kind: "n", flip: true }], wires: "M92 28H400 M170 48V28 M330 48V28 M212 78H288 M250 78V108H170 M170 108V142 M330 108V142 M330 124H400 M170 202V220H330V202 M250 220V238 M250 298V320 M92 298V320 M70 320H290 M134 268H208 M92 238V206 M92 218H150V268", dots: [[250, 78], [170, 108], [330, 124], [250, 220], [150, 268], [92, 218]], words: [["1.8 V", 406, 32], ["in +", 118, 176, "end"], ["in −", 384, 176, "start"], ["bias", 92, 198, "middle"], ["out", 406, 128], ["ground", 296, 324]], volts: [["x", 160, 126, "end"], ["o", 406, 146, "start"], ["t", 260, 214, "start"], ["bn", 160, 288, "start"]] },
};

export default function Drawing({ circuit, result, picked, onPick }: { circuit: Circuit; result: Result | null; picked: string; onPick: (id: string) => void }) {
  const p = PLANS[circuit.id];
  return (
    <svg viewBox={`0 0 ${p.box[0]} ${p.box[1]}`} role="group" aria-label="The circuit as a drawing" className="block h-auto w-full max-w-[620px]">
      <path d={p.wires} fill="none" className="stroke-ghost" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />{p.dots.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="3" className="fill-ghost" />)}
      {p.mos.map(({ id, at: [x, y], kind, flip }) => { const s = flip ? 1 : -1, on = id === picked; return (
        <g key={id} role="button" tabIndex={0} aria-pressed={on} aria-label={`Transistor ${id}`} onClick={() => onPick(id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(id); } }} className={`cursor-pointer outline-none transition-colors ${on ? "text-phosphor" : "text-pale hover:text-bright"} [&:focus-visible>rect]:stroke-phosphor`}>
          <rect x={x - (flip ? 42 : 26)} y={y - 33} width="68" height="66" rx="8" fill={on ? "rgb(var(--bf-phosphor) / .08)" : "transparent"} stroke="transparent" strokeWidth="2" />
          <path d={`M${x} ${y - 30}V${y - 15}H${x + s * 12} M${x} ${y + 30}V${y + 15}H${x + s * 12} M${x + s * 12} ${y - 19}V${y + 19} M${x + s * 18} ${y - 15}V${y + 15} M${x + s * (kind === "p" ? 26 : 18)} ${y}H${x + s * 42}`} fill="none" stroke="currentColor" strokeWidth={on ? 2.4 : 1.8} strokeLinecap="round" />{kind === "p" && <circle cx={x + s * 22} cy={y} r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" />}
          <text x={x - s * 12} y={y + 4} textAnchor={flip ? "end" : "start"} fontSize="13" fontWeight="600" fill="currentColor">{id}</text>
        </g>); })}
      {p.words.map(([t, x, y, a]) => <text key={t} x={x} y={y} textAnchor={a ?? "start"} fontSize="13" className="fill-ghost">{t}</text>)}
      {p.volts.map(([n, x, y, a]) => { const v = result?.volts[n]; return v === undefined ? null : <text key={n} x={x} y={y} textAnchor={a ?? "start"} fontSize="13" fontWeight="600" className="fill-bright tabular-nums">{v.toFixed(2)} V</text>; })}
    </svg>
  );
}
