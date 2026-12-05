"use client";
/**
 * app/skills/page.tsx — verified skills: levels from graded problems (lib/skills.ts), timed assessments, the graded
 * tracks, and the signed credentials you hold (lib/credentials.ts), which anyone can check at /verify/<id>.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PixelLoader from "@/components/pixel/PixelLoader";
import type { SkillStatus } from "@/lib/skills";

type Attempt = { id: string; startedAt: string; endsAt: string; running: boolean; skill: string; level: string; passed: boolean; solved: number; problems: unknown[] };
type Skills = { now: string; minutes: number; skills: SkillStatus[]; attempts: Attempt[]; retakeAt: Record<string, string> };
type Credential = { id: string; kind: string; ref: string; name: string; shown: boolean; issuedAt: string; revokedAt: string | null; linkedIn: string | null };
type Track = { id: string; name: string; solved: number; total: number; complete: boolean };
type Creds = { signing: boolean; credentials: Credential[]; tracks: Track[] };

const btn = "px-2.5 py-1 rounded-lg border text-[12px] disabled:opacity-40";
const date = (s: string) => new Date(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const json = async (r: Response) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error ?? `Request failed (${r.status}).`); return b; };

export default function SkillsPage() {
  const router = useRouter();
  const [skills, setSkills] = useState<Skills | null>(null);
  const [creds, setCreds] = useState<Creds | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ skill: string; name: string; level: string } | null>(null);
  const [understood, setUnderstood] = useState(false);
  const [canLock, setCanLock] = useState(true);
  useEffect(() => setCanLock(!!document.fullscreenEnabled), []);
  const [busy, setBusy] = useState(false);
  // The confirmation sits above the skill cards: bring it into view when a card's button opens it.
  const confirmRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!confirm || !confirmRef.current) return;
    confirmRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    confirmRef.current.focus({ preventScroll: true });
  }, [confirm]);

  const load = useCallback(() => {
    Promise.all([fetch("/api/assessments").then(json), fetch("/api/credentials").then(json)])
      .then(([s, c]) => { setSkills(s); setCreds(c); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null); setBusy(true);
    try { await fn(); load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const issue = (kind: string, ref: string) => act(async () => {
    const b = await json(await fetch("/api/credentials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref }) }));
    router.push(b.url);
  });
  const start = () => confirm && act(async () => {
    const b = await json(await fetch("/api/assessments", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skill: confirm.skill, level: confirm.level, acknowledged: true, fullscreen: document.fullscreenEnabled }) }));
    router.push(`/interview/mock/${b.id}`);
  });
  const patch = (id: string, body: object, method = "PATCH") =>
    act(async () => json(await fetch(`/api/credentials/${id}`, { method, headers: { "Content-Type": "application/json" }, body: method === "DELETE" ? undefined : JSON.stringify(body) })));

  if (!skills || !creds) return error ? <p className="text-[13px] text-danger" role="alert">{error}</p> : <PixelLoader />;

  const held = (kind: string, ref: string) => creds.credentials.find((c) => c.kind === kind && c.ref === ref);
  /** The credential for one thing: its link, "withdrawn", or a button to get it. */
  const credFor = (kind: string, ref: string, issueRef: string, cls: string) => {
    const c = held(kind, ref);
    if (c?.revokedAt) return <span className="text-[12px] text-dim">Credential withdrawn</span>;
    if (c) return <Link href={`/verify/${c.id}`} className={cls}>Signed credential</Link>;
    return <button disabled={busy || !creds.signing} onClick={() => issue(kind, issueRef)} className={`${cls} disabled:opacity-40`}>Get signed credential</button>;
  };
  const waiting = (skill: string, level: string) => {
    const at = skills.retakeAt[`${skill}:${level}`];
    return at && new Date(at).getTime() > Date.now() ? at : null;
  };
  const visible = skills.skills.filter((s) => s.offered.length || s.assessments.length);
  const thin = skills.skills.filter((s) => !s.offered.length && !s.assessments.length);
  const running = skills.attempts.find((a) => a.running);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl">Verified skills</h1>
        <p className="text-[13px] text-ghost mt-2 max-w-3xl">
          Levels come only from problems BitFlow graded against hidden tests. An assessment is a faster way to prove a
          level: {skills.minutes} minutes, two problems you haven&apos;t solved if possible, with hints, editorials and the AI
          tutor closed. Each level, assessment and graded track can become a signed credential anyone can check.
        </p>
      </div>
      {!creds.signing && (
        <p className="text-[12px] text-ghost border border-rim rounded-lg p-3">Signed credentials aren&apos;t set up on this server yet. Levels and assessments still work.</p>
      )}
      {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
      {running && (
        <p className="text-[13px]">
          An assessment is running: <Link href={`/interview/mock/${running.id}`} className="text-info hover:underline">go back to it</Link>.
        </p>
      )}

      {confirm && (
        <section ref={confirmRef} tabIndex={-1} className="border border-phosphor/40 rounded-xl bg-pit p-4 space-y-3 outline-none" aria-label="Start an assessment">
          <h2 className="text-[15px] text-bright">{confirm.name}: {confirm.level} assessment</h2>
          <ul className="text-[12px] text-pale list-disc pl-5 space-y-1">
            <li>{skills.minutes} minutes from when you start. Only Submits inside that time count; you pass by solving every problem.</li>
            <li>It runs in locked mode: fullscreen, in one tab, and Submits from any other tab or device are refused. Leaving it (another tab, window or app), leaving fullscreen or opening it somewhere else is a strike; the third ends it, and it doesn&apos;t pass. Pasting from outside the editor and copying the problem out are turned off.</li>
            <li>Hints, editorials and the AI tutor are closed on its problems until it ends.</li>
            <li>While you work on its problems, BitFlow records your editor timeline: each edit, each paste and its size, and when you leave or come back to the page. It goes into the report, which you can replay, and you choose whether people holding its credential link can replay it too.</li>
            <li>You can retake the same skill and level once a day.</li>
          </ul>
          <label className="flex items-center gap-2 text-[12px] text-pale">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            I understand how the assessment is timed, locked and recorded.
          </label>
          {!canLock && <p className="text-[12px] text-danger">This browser can&apos;t go fullscreen, which locked mode needs: use a computer or tablet browser.</p>}
          <div className="flex gap-2">
            <button onClick={start} disabled={!understood || busy || !canLock} className={`${btn} border-phosphor/60 text-phosphor hover:bg-phosphor/10`}>Start now</button>
            <button onClick={() => setConfirm(null)} className={`${btn} border-rim text-ghost hover:text-pale`}>Cancel</button>
          </div>
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        {visible.map((s) => {
          return (
            <article key={s.id} className="border border-rim rounded-xl bg-pit p-4 space-y-2" aria-label={s.name}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-[15px] text-bright">{s.name}</h2>
                <div className="flex gap-1.5 text-[11px] font-mono">
                  {s.level && <span className="px-2 py-0.5 rounded-full border border-phosphor/40 text-phosphor">{s.level}</span>}
                  {s.assessed && <span className="px-2 py-0.5 rounded-full border border-info/40 text-info" title="Passed a timed assessment">Assessed: {s.assessed}</span>}
                </div>
              </div>
              <p className="text-[12px] text-ghost">{s.blurb}</p>
              <p className="text-[12px] text-pale">
                {s.evidence.length} of {s.pool} graded problems solved.
                {s.next ? ` ${s.next.level} needs ${s.next.missing}.` : s.level ? " The highest level this skill offers." : ""}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {s.assessments.map((level) => {
                  const wait = waiting(s.id, level);
                  return (
                    <button key={level} disabled={busy || !!running || !!wait} title={wait ? `You can retake it after ${new Date(wait).toLocaleString()}` : undefined}
                            onClick={() => { setUnderstood(false); setConfirm({ skill: s.id, name: s.name, level }); }}
                            className={`${btn} border-rim text-pale hover:border-muted hover:text-bright`}>
                      {level} assessment
                    </button>
                  );
                })}
                {s.level && credFor("skill", `${s.id}:${s.level}`, s.id, `${btn} border-phosphor/50 text-phosphor hover:bg-phosphor/10`)}
              </div>
            </article>
          );
        })}
      </section>
      {thin.length > 0 && <p className="text-[12px] text-dim">Not enough problems yet for: {thin.map((s) => s.name).join(", ")}.</p>}

      <section className="space-y-2">
        <h2 className="text-[11px] uppercase tracking-wider text-ghost">Graded tracks</h2>
        <ul className="text-[13px] space-y-1.5">
          {creds.tracks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3">
              <span className="text-pale">{t.name}</span>
              <span className="text-dim font-mono text-[12px]">{t.solved}/{t.total}</span>
              {t.complete && credFor("track", t.id, t.id, "text-[12px] text-phosphor hover:underline")}
            </li>
          ))}
        </ul>
      </section>

      {skills.attempts.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">Your assessments</h2>
          <ul className="text-[13px] space-y-1.5">
            {skills.attempts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3">
                <Link href={`/interview/mock/${a.id}`} className="text-info hover:underline">
                  {skills.skills.find((s) => s.id === a.skill)?.name ?? a.skill}, {a.level}
                </Link>
                <span className="text-dim text-[12px]">{date(a.startedAt)}</span>
                <span className={`text-[12px] ${a.running ? "text-ghost" : a.passed ? "text-phosphor" : "text-danger"}`}>
                  {a.running ? "Running" : a.passed ? "Passed" : `Not passed (${a.solved}/${a.problems.length})`}
                </span>
                {a.passed && credFor("assessment", a.id, a.id, "text-[12px] text-phosphor hover:underline")}
              </li>
            ))}
          </ul>
        </section>
      )}

      {creds.credentials.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">Your credentials</h2>
          <ul className="text-[13px] space-y-2">
            {creds.credentials.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3">
                <Link href={`/verify/${c.id}`} className="text-info hover:underline">{c.name}</Link>
                <span className="text-dim text-[12px]">{date(c.issuedAt)}</span>
                {c.revokedAt ? <span className="text-[12px] text-danger">Withdrawn</span> : (
                  <>
                    <label className="flex items-center gap-1.5 text-[12px] text-ghost">
                      <input type="checkbox" checked={c.shown} disabled={busy} onChange={(e) => patch(c.id, { shown: e.target.checked })} />
                      On my public profile
                    </label>
                    {c.linkedIn && <a href={c.linkedIn} target="_blank" rel="noopener noreferrer" className="text-[12px] text-info hover:underline">Add to LinkedIn</a>}
                    <button disabled={busy} className="text-[12px] text-ghost hover:text-danger"
                            onClick={() => { if (window.confirm(`Withdraw "${c.name}"? Its link will show it as withdrawn, and it can't be issued again.`)) patch(c.id, {}, "DELETE"); }}>
                      Withdraw
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
