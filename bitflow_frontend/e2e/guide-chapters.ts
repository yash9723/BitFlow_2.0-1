/**
 * e2e/guide-chapters.ts — which chapters of the user guide a change could affect. Reads the changed files, one a line and from the
 * repository's root, and prints the chapters for GUIDE_CHAPTERS (e2e/guide.spec.ts). Usage: git diff --name-only HEAD^1 HEAD | npx tsx e2e/guide-chapters.ts
 * A chapter is affected by its own files, and by anything its pages import, however indirectly. What every page has (the header, the
 * menu, the root layout) only brings in "start": all the chapters are run by hand before each release.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { CHAPTERS } from "@/content/guide";

const root = join(__dirname, ".."), short = (f: string) => relative(root, f).replace(/\\/g, "/");
const inside = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? inside(f) : /\.tsx?$/.test(n) ? [f] : []; }) : []);
const find = (from: string, name: string) => { const base = name.startsWith("@/") ? join(root, name.slice(2)) : join(dirname(from), name); return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((f) => existsSync(f) && statSync(f).isFile()); };
const cache = new Map<string, string[]>();
const imports = (f: string) => { if (!cache.has(f)) cache.set(f, [...readFileSync(f, "utf8").matchAll(/(?:from|import)\s*\(?\s*["']((?:@\/|\.)[^"']+)["']/g)].map((m) => find(f, m[1])).filter((x): x is string => !!x)); return cache.get(f)!; };
/** These files and everything they import, except through `stop`. */
const all = (start: string[], stop = new Set<string>()) => { const seen = new Set<string>(), todo = [...start]; while (todo.length) { const f = todo.pop()!; if (seen.has(f) || stop.has(f)) continue; seen.add(f); if (/\.tsx?$/.test(f)) todo.push(...imports(f)); } return seen; };

const common = all(["app/layout.tsx", "components/SiteHeader.tsx", "components/SiteFooter.tsx"].map((f) => join(root, f)));
const files = readFileSync(0, "utf8").split(/\r?\n/), changed = files.filter((f) => f.startsWith("bitflow_frontend/")).map((f) => f.slice("bitflow_frontend/".length)), hit = new Set<string>();
if (changed.some((f) => /^(prisma\/schema|package(-lock)?\.json|next\.config|e2e\/guide\.spec|lib\/guide\/|components\/guide\/Tour)/.test(f))) for (const c of CHAPTERS) hit.add(c.slug);
else for (const c of CHAPTERS) {
  const parts = [...new Set(c.tasks.map((t) => t.page.split(/[/?]/)[1]))], own = parts.flatMap((p) => (p ? [...inside(join(root, "app", p)), ...inside(join(root, "app/api", p))] : [join(root, "app/page.tsx")]));
  const uses = new Set([...all(own, common)].map(short));
  if (changed.some((f) => uses.has(f) || f === `content/guide/${c.slug}.ts` || f.startsWith(`e2e/guide/${c.slug}.`) || f.startsWith(`public/guide/${c.slug}/`))) hit.add(c.slug);
}
if (changed.some((f) => common.has(join(root, f)) && !f.startsWith("content/guide/"))) hit.add("start");
// Chapters that type commands also depend on the command-line tool and on the terminal they are typed in.
if (files.some((f) => /^(cli\/|bitflow_frontend\/(e2e\/guide-terminal|public\/downloads\/bitflow-cli|app\/api\/(checks|ip|tokens)\/))/.test(f))) for (const c of CHAPTERS) if (c.tasks.some((t) => t.steps.some((s) => s.run))) hit.add(c.slug);
console.log([...hit].join(",") || "none");
