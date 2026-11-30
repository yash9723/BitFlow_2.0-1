#!/usr/bin/env node
/**
 * action/comment.mjs — keeps one BitFlow comment on a pull request: updates the comment that carries the marker
 * (cli/format.mjs COMMENT_MARKER) if there is one, else adds it. Uses the workflow's token (GH_TOKEN), REPO and PR.
 * Never fails the job: a fork's pull request has a read-only token, and the annotations and job summary still show.
 */
import { readFileSync, existsSync } from "node:fs";
import { COMMENT_MARKER } from "../cli/format.mjs";

/** The id of our comment among a page of issue comments, or null. */
export const ourComment = (comments) => comments.find((c) => typeof c?.body === "string" && c.body.startsWith(COMMENT_MARKER))?.id ?? null;

async function main() {
  const [file] = process.argv.slice(2);
  const { GH_TOKEN, REPO, PR } = process.env;
  const api = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  if (!file || !existsSync(file)) { console.log("BitFlow: no report to comment with."); return; }
  if (!GH_TOKEN || !REPO || !/^\d+$/.test(PR ?? "")) { console.log("BitFlow: not a pull request, or no token; skipping the comment."); return; }
  const body = readFileSync(file, "utf8");
  const headers = { Authorization: `Bearer ${GH_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "bitflow-check-action" };

  let id = null;
  for (let page = 1; page <= 10 && id === null; page++) {
    const r = await fetch(`${api}/repos/${REPO}/issues/${PR}/comments?per_page=100&page=${page}`, { headers });
    if (!r.ok) break;
    const list = await r.json();
    id = ourComment(list);
    if (list.length < 100) break;
  }
  const r = id
    ? await fetch(`${api}/repos/${REPO}/issues/comments/${id}`, { method: "PATCH", headers, body: JSON.stringify({ body }) })
    : await fetch(`${api}/repos/${REPO}/issues/${PR}/comments`, { method: "POST", headers, body: JSON.stringify({ body }) });
  if (!r.ok) console.log(`::warning title=BitFlow::Couldn't write the pull-request comment (${r.status}). It needs "permissions: pull-requests: write"; pull requests from forks can't get it.`);
  else console.log(`BitFlow: ${id ? "updated" : "added"} the pull-request comment.`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("comment.mjs")) {
  main().catch((e) => console.log(`::warning title=BitFlow::Couldn't write the pull-request comment: ${e.message}`));
}
