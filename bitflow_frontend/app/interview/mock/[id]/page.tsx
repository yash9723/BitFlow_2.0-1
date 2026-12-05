"use client";
/** One mock interview: the clock and problems while it runs, the report once it ends. */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatDuration, useServerClock } from "../../../contests/clock";
import PixelLoader from "@/components/pixel/PixelLoader";
import { skillById } from "@/lib/skills";
import { STRIKES_TO_END, STRIKE_TEXT, type StrikeKind } from "@/lib/lock";

type Problem = { slug: string; title: string; difficulty: string; href: string; solved: boolean; attempts: number; minutes: number | null; gateCount: number | null;
                 repeat: boolean; signals: string[] };
type Mock = { id: string; startedAt: string; endsAt: string; running: boolean; solved: number; problems: Problem[];
              skill: string | null; level: string | null; passed: boolean; replayShared: boolean;
              locked?: boolean; recorded?: boolean; strikes?: number; strikeLog?: { at: string; kind: StrikeKind }[]; endReason?: string | null };
type Data = { now: string; mock: Mock };

const REFRESH_MS = 15_000;
const OK = async (r: Response) => (r.ok ? r.json() : Promise.reject((await r.json().catch(() => ({}))).error ?? "Couldn't load this mock interview."));

export default function MockInterviewPage({ params }: { params: { id: string } }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const now = useServerClock(data?.now);
  const url = `/api/interview/mock/${encodeURIComponent(params.id)}`;

  const load = useCallback(() => {
    fetch(url).then(OK).then((d) => { setData(d); setError(null); }).catch((e) => setError(String(e)));
  }, [url]);

  useEffect(() => { load(); }, [load]);

  const end = data ? new Date(data.mock.endsAt).getTime() : 0;
  const running = !!data && now < end;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, REFRESH_MS);
    window.addEventListener("focus", load);
    return () => { clearInterval(t); window.removeEventListener("focus", load); };
  }, [running, load]);
  // Reload once when time runs out, for the final results.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) load();
    wasRunning.current = running;
  }, [running, load]);

  async function endNow() {
    if (!window.confirm("End the mock now? Submits after this won't count.")) return;
    setEnding(true);
    await fetch(url, { method: "POST" }).then(OK).then(setData).catch((e) => setError(String(e)));
    setEnding(false);
  }

  if (error && !data) {
    return <div className="space-y-3"><p className="text-[13px] text-danger">{error}</p><Link href="/interview" className="text-[12px] text-info hover:underline">← Interview prep</Link></div>;
  }
  if (!data) return <PixelLoader />;

  const { mock } = data;
  const took = Math.max(0, end - new Date(mock.startedAt).getTime());
  const skillName = mock.skill ? skillById(mock.skill)?.name ?? mock.skill : null;
  const what = skillName ? "Assessment" : "Mock interview";

  async function getCredential() {
    setError(null);
    const r = await fetch("/api/credentials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "assessment", ref: mock.id }) });
    const b = await r.json().catch(() => ({}));
    if (r.ok) window.location.href = b.url; else setError(b.error ?? "Couldn't issue the credential.");
  }
  async function shareReplay(on: boolean) {
    const r = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ replayShared: on }) });
    if (r.ok) setData({ ...data!, mock: { ...mock, replayShared: on } });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={skillName ? "/skills" : "/interview"} className="text-[11px] text-dim hover:text-ghost">{skillName ? "← Verified skills" : "← Interview prep"}</Link>
        <h1 className="font-serif text-3xl mt-1">{running ? what : `${what} report`}{skillName && <span className="text-ghost">: {skillName}, {mock.level}</span>}</h1>
        <p className="text-[12px] text-ghost mt-1">Started {new Date(mock.startedAt).toLocaleString()}</p>
      </div>

      {running ? (
        <div className="border border-phosphor/40 rounded-xl p-4 bg-pit flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-ghost">Time left</div>
            <div className="font-mono text-2xl text-bright" aria-live="off">{formatDuration(end - now)}</div>
          </div>
          <button onClick={endNow} disabled={ending} className="px-3 py-1.5 rounded-lg border border-rim text-[12px] text-pale hover:text-bright hover:border-muted disabled:opacity-50">
            {ending ? "Ending…" : "End now"}
          </button>
        </div>
      ) : (
        <div className="border border-rim rounded-xl p-4 bg-pit">
          <div className="font-mono text-2xl text-bright">
            {mock.solved} of {mock.problems.length} solved
            {skillName && <span className={`ml-3 text-[14px] ${mock.passed ? "text-phosphor" : "text-danger"}`}>{mock.passed ? "Passed" : "Not passed"}</span>}
          </div>
          <p className="text-[12px] text-ghost mt-1">
            {mock.endReason === "strikes" ? `Ended after ${STRIKES_TO_END} strikes, ${formatDuration(took)} in.` : `Finished after ${formatDuration(took)}.`}
          </p>
          {!!mock.strikeLog?.length && (
            <ul className="text-[12px] text-danger mt-2 space-y-0.5" aria-label="Strikes">
              {mock.strikeLog.map((s, i) => (
                <li key={i}>Strike {i + 1}, {formatDuration(new Date(s.at).getTime() - new Date(mock.startedAt).getTime())} in: {STRIKE_TEXT[s.kind]}.</li>
              ))}
            </ul>
          )}
          {skillName && (
            <div className="flex flex-wrap items-center gap-3 mt-3 text-[12px]">
              {mock.passed && (
                <button onClick={getCredential} className="px-3 py-1.5 rounded-lg border border-phosphor/50 text-phosphor hover:bg-phosphor/10">Get signed credential</button>
              )}
              <Link href={`/replay/${mock.id}`} className="text-info hover:underline">Replay the timeline</Link>
              <label className="flex items-center gap-1.5 text-ghost">
                <input type="checkbox" checked={mock.replayShared} onChange={(e) => shareReplay(e.target.checked)} />
                Let people with the credential link replay it
              </label>
            </div>
          )}
          {error && <p className="text-[12px] text-danger mt-2" role="alert">{error}</p>}
        </div>
      )}

      <div className="overflow-x-auto border border-rim rounded-xl bg-pit">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="text-dim text-left border-b border-rim font-mono">
              <th className="font-normal px-3 py-2">Problem</th>
              <th className="font-normal px-3 py-2">Level</th>
              <th className="font-normal px-3 py-2">Result</th>
              <th className="font-normal px-3 py-2 text-right" title="Minutes from the start of the mock to the accepted Submit">Solved at</th>
              <th className="font-normal px-3 py-2 text-right">Submits</th>
              <th className="font-normal px-3 py-2 text-right" title="Two-input gates and muxes after synthesis">Gates</th>
              {(skillName || mock.recorded) && !running && <th className="font-normal px-3 py-2">Notes</th>}
            </tr>
          </thead>
          <tbody>
            {mock.problems.map((p) => (
              <tr key={p.slug} className="border-b border-rim/40 last:border-0 text-pale">
                <td className="px-3 py-2"><Link href={p.href} className="text-info hover:underline">{p.title}</Link></td>
                <td className="px-3 py-2">{p.difficulty}</td>
                <td className={`px-3 py-2 ${p.solved ? "text-phosphor" : running ? "text-dim" : "text-danger"}`}>{p.solved ? "Solved" : running ? "Open" : "Not solved"}</td>
                <td className="px-3 py-2 text-right font-mono">{p.minutes === null ? "–" : `${p.minutes} min`}</td>
                <td className="px-3 py-2 text-right font-mono">{p.attempts}</td>
                <td className="px-3 py-2 text-right font-mono">{p.gateCount ?? "–"}</td>
                {(skillName || mock.recorded) && !running && (
                  <td className="px-3 py-2 text-ghost">
                    {[...(p.repeat ? ["Solved before the assessment."] : []), ...p.signals].join(" ") || "–"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-dim">
        {running
          ? `Only Submit counts, not Run, even on a problem you solved before. The AI tutor is off until the ${skillName ? "assessment" : "mock"} ends, and hints and editorials are closed on these problems.${mock.recorded ? " Your edits, pastes and time away from these problems' pages are recorded for the report." : ""}${mock.locked ? ` It's locked: fullscreen, one tab, ${STRIKES_TO_END} strikes and it ends.` : ""}`
          : `Only Submits made during the ${skillName ? "assessment" : "mock"} are counted. Hints, editorials and the AI tutor are open again.${mock.recorded ? " Notes are what the editor timeline shows; they're for a reviewer to weigh, not a verdict." : ""}`}
      </p>
    </div>
  );
}
