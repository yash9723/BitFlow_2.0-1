/**
 * scripts/arxiv-harvest.mjs — BitFlow's own copy of arXiv's hardware-architecture papers (cs.AR), for Ask BitStorm
 * (lib/answer.ts). Writes content/arxiv/cs-ar.json: the newest papers' id, title, authors, date and abstract.
 *
 *   node scripts/arxiv-harvest.mjs [count]      (default 2000)
 *
 * Run monthly by .github/workflows/arxiv.yml, never per question: no BitFlow user's question ever goes to arXiv.
 * arXiv's API terms (https://info.arxiv.org/help/api/tou.html): descriptive metadata, abstracts included, is CC0;
 * one request every three seconds, one connection at a time; link readers to the abstract page; don't store or serve
 * the papers themselves. No dependencies.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WANT = Number(process.argv[2] ?? 2000);
const PAGE = 200;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "content", "arxiv", "cs-ar.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => s.replace(/\s+/g, " ").trim();
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(xml); return m ? unescape(clean(m[1])) : ""; };

/** The papers in one page of the arXiv API's Atom feed. */
export function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: tag(e, "id").replace(/^https?:\/\/arxiv\.org\/abs\//, "").replace(/v\d+$/, ""),
    title: tag(e, "title"),
    authors: [...e.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => unescape(clean(m[1]))),
    published: tag(e, "published").slice(0, 10),
    abstract: tag(e, "summary"),
  })).filter((p) => p.id && p.title && p.abstract);
}

async function main() {
  const papers = new Map();
  for (let start = 0; papers.size < WANT; start += PAGE) {
    const url = `https://export.arxiv.org/api/query?search_query=cat:cs.AR&sortBy=submittedDate&sortOrder=descending&start=${start}&max_results=${PAGE}`;
    const res = await fetch(url, { headers: { "User-Agent": "bitflow-arxiv-harvest/1.0 (https://bitflowvlsi.com)" } });
    if (!res.ok) throw new Error(`arXiv answered ${res.status} for start=${start}`);
    const page = parseFeed(await res.text());
    for (const p of page) if (papers.size < WANT) papers.set(p.id, p);
    console.error(`${papers.size} papers`);
    if (page.length < PAGE) break;           // the end of the category
    await sleep(3100);                       // arXiv's limit: one request every three seconds
  }
  if (papers.size < 50) throw new Error(`only ${papers.size} papers: not overwriting the copy`);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ source: "arXiv cs.AR, https://arxiv.org (metadata CC0)", fetched: new Date().toISOString().slice(0, 10), papers: [...papers.values()] }) + "\n");
  console.error(`wrote ${OUT}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1); });
