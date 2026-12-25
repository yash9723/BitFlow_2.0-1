/** components/bugs/Pictures.tsx — a small drawing of each famous bug, for the list (/famous-bugs). */
import { ROWS, RUNS, down, edge } from "@/lib/bugs/draw";
import { divide, KNOWN } from "@/lib/bugs/srt";

const FILL: Record<string, string> = { "2": "rgb(var(--bf-phosphor) / 0.6)", "1": "rgb(var(--bf-phosphor) / 0.25)", "0": "transparent", "-1": "rgb(var(--bf-info) / 0.25)", "-2": "rgb(var(--bf-info) / 0.55)" };

/** The top of the table, near the edge that was drawn wrong, and the famous remainder in its gap. */
export function TablePicture() {
  const w = 24, h = 900, d = divide(KNOWN[0].a, KNOWN[0].b), P = d.steps[d.hole].P;
  return (
    <svg viewBox="0 118 384 220" role="img" aria-label="Part of the Pentium's table. The top band has to cover everything under a dashed line, and in every column it leaves out a corner. A red dot sits in one of them." className="block h-auto w-full max-w-[430px]">
      {RUNS.filter((r) => r.q > 0).map((r) => <rect key={`${r.D}:${r.from}`} x={(r.D - 16) * w} y={down(r.to + 1) * h} width={w - 1.5} height={((r.to - r.from + 1) / ROWS) * h} fill={FILL[r.q]} />)}
      <path d={edge(w, h, 1)} fill="none" stroke="rgb(var(--bf-pale))" strokeWidth={1.5} strokeDasharray="5 4" />
      <circle cx={(d.D - 16) * w + w / 2 - 0.75} cy={(down(P) - 0.5 / ROWS) * h} r={6} fill="rgb(var(--bf-danger))" stroke="rgb(var(--bf-bright))" strokeWidth={2} />
    </svg>
  );
}

/** Switch-on: the cover's pyro is on until the crystal's first tick clears it. */
export function WakePicture() {
  const ticks = Array.from({ length: 14 }, (_, k) => `H${254 + k * 10}V58h5V84`).join("");
  return (
    <svg viewBox="0 0 400 190" role="img" aria-label="Two traces from switch-on. The cover's charge is on from the start, and only goes off at the crystal's first tick." className="block h-auto w-full max-w-[430px]" fill="none" strokeWidth={2}>
      <rect x={38} y={34} width={216} height={132} fill="rgb(var(--bf-warn) / 0.1)" />
      <text x={0} y={50} className="fill-ghost text-[13px]">Crystal</text><path d={`M0 84${ticks}H400`} stroke="rgb(var(--bf-info))" />
      <text x={0} y={122} className="fill-ghost text-[13px]">Cover</text><path d="M0 158H38V130H254V158H400" stroke="rgb(var(--bf-danger))" strokeWidth={3} />
      <text x={146} y={24} textAnchor="middle" stroke="none" className="fill-warn text-[13px]">no reset yet</text>
    </svg>
  );
}
