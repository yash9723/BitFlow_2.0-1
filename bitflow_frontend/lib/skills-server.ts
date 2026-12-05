/**
 * lib/skills-server.ts — verified skills in the database: the problem bank, a learner's graded evidence, their
 * assessments, and issuing signed credentials (rules: lib/skills.ts, lib/credentials.ts). Server only.
 *
 * Every credential is checked again here when it's asked for, from the database; nothing the browser says counts.
 */
import { prisma } from "@/lib/prisma";
import { recordActivity } from "@/lib/social-server";
import { SITE_URL } from "@/lib/site";
import { tierOf } from "@/lib/interview";
import { mockReport } from "@/lib/interview-server";
import { trackById, trackCounts } from "@/lib/tracks";
import { computeSkills, isLevel, skillById, type PassedAssessment, type SkillProblem, type Solve } from "@/lib/skills";
import { credentialClaims, credentialKey, newCredentialId, signCredential, type Achievement, type CredentialKind, type Evidence } from "@/lib/credentials";

const tagsOf = (json: string) => { try { const t = JSON.parse(json); return Array.isArray(t) ? t.map(String) : []; } catch { return []; } };
const countOf = (json: string) => { try { const v = JSON.parse(json); return Array.isArray(v) ? v.length : 0; } catch { return 0; } };

export async function skillBank(): Promise<SkillProblem[]> {
  const rows = await prisma.question.findMany({
    where: { archived: false },
    select: { slug: true, title: true, difficulty: true, category: true, tags: true, learningLevel: true, problemType: true, unlockAfter: true },
  });
  return rows.map((r) => ({ ...r, tags: tagsOf(r.tags) }));
}

/** Server-graded solves: UserProgress.solved is set only by an accepted SUBMIT (lib/record-submission.ts). */
export async function gradedSolves(userId: string): Promise<Solve[]> {
  const rows = await prisma.userProgress.findMany({
    where: { userId, solved: true, question: { archived: false } },
    select: { firstSolvedAt: true, updatedAt: true, hintsUnlocked: true, question: { select: { slug: true, title: true, difficulty: true } } },
  });
  return rows.map((r) => ({
    slug: r.question.slug, title: r.question.title, difficulty: r.question.difficulty,
    solvedAt: (r.firstSolvedAt ?? r.updatedAt).toISOString(), hints: countOf(r.hintsUnlocked),
  }));
}

/** A learner's assessments, newest first, each with its live report (results, signals). */
export async function assessmentReports(userId: string, take = 30) {
  const rows = await prisma.mockInterview.findMany({ where: { userId, skill: { not: null } }, orderBy: { startedAt: "desc" }, take });
  const now = new Date();
  return Promise.all(rows.map((r) => mockReport(r, now)));
}

export async function passedAssessments(userId: string): Promise<PassedAssessment[]> {
  return (await assessmentReports(userId, 100)).flatMap((r) =>
    !r.running && r.skill && r.level && isLevel(r.level) && r.passed ? [{ skill: r.skill, level: r.level, id: r.id, at: r.endsAt.toISOString() }] : []);
}

export async function userSkills(userId: string) {
  const [bank, solves, passed] = await Promise.all([skillBank(), gradedSolves(userId), passedAssessments(userId)]);
  return computeSkills(bank, solves, passed);
}

type Issued = { credential: { id: string; kind: string; ref: string; issuedAt: Date; revokedAt: Date | null } } | { error: string; status: number };

/** Signs and stores a credential, or returns the one already issued for the same thing. */
async function issue(userId: string, kind: CredentialKind, ref: string, achievement: Achievement, evidence: Evidence[]): Promise<Issued> {
  const existing = await prisma.credential.findUnique({ where: { userId_kind_ref: { userId, kind, ref } } });
  if (existing) {
    return existing.revokedAt ? { error: "You withdrew this credential, so it can't be issued again.", status: 409 } : { credential: existing };
  }
  const key = credentialKey();
  if (!key) return { error: "Signed credentials aren't set up on this server yet.", status: 503 };
  const id = newCredentialId();
  const issuedAt = new Date();
  const jwt = signCredential(credentialClaims(SITE_URL, id, kind, achievement, evidence, issuedAt), key);
  const credential = await prisma.credential.create({ data: { id, userId, kind, ref, jwt, issuedAt } });
  if (kind !== "track") await recordActivity(userId, "credential", id, achievement.name, `/verify/${id}`);   // a track's certificate is already news
  return { credential };
}

const GRADED = "Graded by BitFlow's simulator against hidden tests; only accepted Submits count.";

export async function issueTrack(userId: string, trackId: string): Promise<Issued> {
  const track = trackById(trackId);
  if (!track) return { error: "Unknown track.", status: 400 };
  // Lesson tracks are checked in the learner's browser: a certificate, but nothing to sign.
  if (track.lessons) return { error: `${track.name} is checked in your browser, so it has a certificate but no signed credential.`, status: 400 };
  const { total, solved } = await trackCounts(track, userId);
  if (total === 0 || solved < total) return { error: `Solve every problem in ${track.name} first (${solved}/${total}).`, status: 403 };
  return issue(userId, "track", track.id, {
    name: track.name, description: track.description, criteria: `Solved all ${total} problems of the track. ${GRADED}`,
  }, [{ label: `${total} problems solved`, date: new Date().toISOString().slice(0, 10) }]);
}

export async function issueSkill(userId: string, skillId: string): Promise<Issued> {
  const skill = skillById(skillId);
  if (!skill) return { error: "Unknown skill.", status: 400 };
  const status = (await userSkills(userId)).find((s) => s.id === skill.id)!;
  if (!status.level) return { error: `Reach a level in ${skill.name} first${status.next ? ` (${status.next.missing})` : ""}.`, status: 403 };
  return issue(userId, "skill", `${skill.id}:${status.level}`, {
    name: `${skill.name}: ${status.level}`, description: skill.blurb,
    criteria: `Reached ${status.level} in ${skill.name} through graded problems. ${GRADED}`,
  }, status.evidence.slice(0, 40).map((e) => ({
    label: e.title, href: `${SITE_URL}/problems/${e.slug}`, date: e.solvedAt.slice(0, 10),
    detail: `${tierOf(e.difficulty) ?? e.difficulty}${e.hints ? `, ${e.hints} hint${e.hints === 1 ? "" : "s"}` : ", no hints"}`,
  })));
}

export async function issueAssessment(userId: string, mockId: string): Promise<Issued> {
  const row = await prisma.mockInterview.findFirst({ where: { id: mockId, userId, skill: { not: null } } });
  if (!row) return { error: "Assessment not found.", status: 404 };
  const r = await mockReport(row);
  if (r.running) return { error: "The assessment is still running.", status: 409 };
  if (!r.passed) return { error: "Only a passed assessment gets a credential.", status: 403 };
  const skill = skillById(r.skill!)!;
  return issue(userId, "assessment", row.id, {
    name: `${skill.name}: ${r.level} (assessed)`, description: skill.blurb,
    criteria: `Solved every problem of a timed ${r.level} assessment in ${skill.name}, with hints, editorials and the AI tutor closed and the editor timeline recorded${row.locked ? `, in locked mode (${r.strikes} of 3 strikes)` : ""}. ${GRADED}`,
  }, r.problems.map((p) => ({
    label: p.title, href: `${SITE_URL}${p.href}`, date: r.endsAt.toISOString().slice(0, 10),
    detail: [p.difficulty, `solved at ${p.minutes} min`, `${p.attempts} Submit${p.attempts === 1 ? "" : "s"}`,
             ...(p.repeat ? ["solved before the assessment"] : []), ...p.signals].join("; "),
  })));
}
