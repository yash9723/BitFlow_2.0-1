"use client";
/**
 * components/dashboard/LayoutEditor.tsx — reorder and hide the dashboard's sections (lib/prefs.ts dash). Each change
 * shows at once below; it is saved with the reader's prefs, so the layout follows them to other devices. The
 * account notices at the top (guardian, announcements, recovery code) are not sections and always show.
 */
import { DEFAULT_PREFS, dashLayout, dashString, type DashSection } from "@/lib/prefs";

const NAME: Record<DashSection, string> = {
  today: "Today", week: "This week (league and review)", workspaces: "Workspaces", studio: "Design Studio", activity: "Activity and recent solves",
  following: "Following", invite: "Invite", steps: "First steps",
};

export default function LayoutEditor({ dash, onChange, onClose }: { dash: string; onChange: (dash: string) => void; onClose: () => void }) {
  const all = dashLayout(dash);
  const steps = all.find((s) => s.id === "steps")!;
  const order = all.filter((s) => s.id !== "steps");   // first steps sit in the greeting: hide-only
  const save = (next: typeof order, st = steps) => onChange(dashString([...next, st]));
  const move = (i: number, d: -1 | 1) => { const next = [...order]; [next[i], next[i + d]] = [next[i + d], next[i]]; save(next); };
  const btn = "w-7 h-7 rounded border border-rim text-ghost hover:text-bright disabled:opacity-30 disabled:hover:text-ghost";

  return (
    <section aria-label="Dashboard layout" className="rounded-xl border border-phosphor/30 bg-pit p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
        <h2 className="font-term text-[14px] lowercase text-bright"><span className="text-phosphor" aria-hidden>&gt; </span>layout</h2>
        <div className="flex gap-2 text-[11px]">
          <button type="button" onClick={() => onChange(DEFAULT_PREFS.dash)} className="px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright">Reset</button>
          <button type="button" onClick={onClose} className="px-3 py-1 rounded bg-phosphor text-void font-semibold">Done</button>
        </div>
      </div>
      <ol className="divide-y divide-rim/60">
        {order.map((s, i) => (
          <li key={s.id} className="flex items-center gap-3 py-2">
            <label className="flex flex-1 items-center gap-2.5 text-[13px] min-w-0">
              <input type="checkbox" checked={!s.hidden} onChange={() => save(order.map((o, k) => (k === i ? { ...o, hidden: !o.hidden } : o)))} />
              <span className={`truncate ${s.hidden ? "text-dim line-through" : "text-pale"}`}>{NAME[s.id]}</span>
            </label>
            <button type="button" className={btn} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${NAME[s.id]} up`}>↑</button>
            <button type="button" className={btn} onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={`Move ${NAME[s.id]} down`}>↓</button>
          </li>
        ))}
      </ol>
      <label className="mt-3 flex items-center gap-2.5 text-[12px] text-ghost">
        <input type="checkbox" checked={!steps.hidden} onChange={() => save(order, { ...steps, hidden: !steps.hidden })} />
        Show first steps while there are steps left (new accounts)
      </label>
    </section>
  );
}
