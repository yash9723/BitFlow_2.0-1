/**
 * POST /api/ask — a BitStorm answer (lib/answer.ts): the question's best sources from BitFlow's articles, Academy and
 * problem statements, and the asker's own BitStorm runs, then, when the AI may answer, a short answer that cites
 * them as [n].
 *
 * Body: { question }. Returns { sources, answer: string | null, cited: number[], notice?: string }.
 * Sources come back even when the AI can't answer (not configured, guardian consent missing, a mock interview
 * running, a limit or the budget reached): notice says why. Questions aren't stored, and their text isn't logged.
 */
import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { aiGate } from "@/lib/ai-gate";
import { AINotConfiguredError, LITE_MODEL, getProvider, pickModel } from "@/lib/ai-providers";
import { recordUsage } from "@/lib/ai-budget";
import { reportError } from "@/lib/error-log";
import { problemHref } from "@/lib/problem-href";
import { ARTICLES } from "@/lib/articles";
import { ACADEMY_TOPICS } from "@/lib/academy-content";
import {
  MAX_PAPERS, MAX_QUESTION, SYSTEM_PROMPT, academyDocs, articleDocs, buildIndex, buildPrompt, cleanCitations, needsPapers, paperDoc,
  problemDoc, rank, rankIndex, sourcesOf, stormDoc, type Doc, type Index, type Paper,
} from "@/lib/answer";
import arxiv from "@/content/arxiv/cs-ar.json";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const PROVIDER_MS = 25_000;   // per model try; two tries fit in maxDuration

let staticDocs: Doc[] | null = null;
let paperIndex: Index | null = null;   // ~2000 arXiv cs.AR abstracts (scripts/arxiv-harvest.mjs), indexed once per server

/**
 * How often Ask is answered from BitFlow alone, needs arXiv papers, or finds nothing: one daily counter each in
 * PageView (seen in /admin's analytics). No question text, no user.
 */
async function count(path: string) {
  const key = { day: new Date().toISOString().slice(0, 10), path, referrer: "" };
  await prisma.pageView.upsert({ where: { day_path_referrer: key }, create: { ...key, count: 1 }, update: { count: { increment: 1 } } })
    .catch(() => prisma.pageView.update({ where: { day_path_referrer: key }, data: { count: { increment: 1 } } }).catch(() => {}));
}

/** Every open problem's public statement; locked "find the bug" problems and archived ones are left out (lib/unlock.ts). */
const problemDocs = unstable_cache(async () => {
  const qs = await prisma.question.findMany({
    where: { archived: false, unlockAfter: null },
    select: { slug: true, title: true, statement: true, category: true, learningLevel: true },
  });
  return qs.map((q) => problemDoc({ ...q, href: problemHref(q) }));
}, ["answer-problem-docs"], { revalidate: 3600 });

/** The asker's own finished BitStorm runs (only theirs: a report is public by its link, not listed). */
async function myRunDocs(userId: string): Promise<Doc[]> {
  const runs = await prisma.stormRun.findMany({ where: { userId, status: "done" }, orderBy: { createdAt: "desc" }, take: 20,
                                               select: { id: true, title: true, spec: true, points: true } });
  return runs.flatMap((r) => { try { return [stormDoc({ ...r, spec: JSON.parse(r.spec), points: JSON.parse(r.points) })]; } catch { return []; } });
}

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  const { success } = await rateLimit(request, { limit: 30, windowMs: 60_000, prefix: "ask", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many questions at once. Please wait a moment." }, { status: 429 });

  const body = await request.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 3 || question.length > MAX_QUESTION) return NextResponse.json({ error: `Ask in 3 to ${MAX_QUESTION} characters.` }, { status: 400 });

  staticDocs ??= [...articleDocs(ARTICLES), ...academyDocs(ACADEMY_TOPICS)];
  const own = rank([...staticDocs, ...(await problemDocs()), ...(await myRunDocs(me.id))], question);
  paperIndex ??= buildIndex((arxiv.papers as Paper[]).map(paperDoc));
  const papers = needsPapers(question, own) ? rankIndex(paperIndex, question, MAX_PAPERS, 2) : [];
  const docs = [...own, ...papers];
  await count(docs.length ? (papers.length ? "/ask#papers" : "/ask#answered") : "/ask#uncovered");
  const sources = sourcesOf(docs);
  const reply = (extra: { answer?: string | null; cited?: number[]; notice?: string }) =>
    NextResponse.json({ sources, answer: null, cited: [], ...extra });
  if (!docs.length) return reply({ notice: "Nothing on BitFlow covers that yet. Try other words, or ask about Verilog, digital logic or chip design." });

  const gate = await aiGate(request, me, "BitStorm answers");
  if ("denied" in gate) return reply({ notice: (await gate.denied.json()).error });

  const { model } = pickModel("sandbox", gate.budget);
  const prompt = [{ role: "user" as const, content: buildPrompt(question, docs) }];
  // An overloaded model can answer 503 or hang: give each try PROVIDER_MS, then one try on the Lite model.
  for (const m of model === LITE_MODEL() ? [model] : [model, LITE_MODEL()]) {
    try {
      const started = Date.now();
      const res = await Promise.race([
        getProvider().chat(prompt, SYSTEM_PROMPT, { userId: me.id, model: m, skipAgent: true }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer in ${PROVIDER_MS / 1000}s`)), PROVIDER_MS)),
      ]);
      await recordUsage({ userId: me.id, kind: "ask", provider: res.provider, model: res.model ?? m, usage: res.usage ?? null, latencyMs: Date.now() - started });
      const { text, cited } = cleanCitations(res.content, docs.length);
      return reply({ answer: text, cited });
    } catch (err) {
      if (err instanceof AINotConfiguredError) return reply({ notice: "AI answers aren't set up on this server; here are the best sources." });
      await reportError(`[ask] provider error (${m}):`, err instanceof Error ? err.message : "unknown");
    }
  }
  return reply({ notice: "The AI couldn't answer just now; here are the best sources." });
}
