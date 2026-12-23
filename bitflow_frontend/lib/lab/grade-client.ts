/** lib/lab/grade-client.ts — grade a lesson in a worker (grade.worker.ts), or here when the browser won't start one. */
import type { BoardNetlist } from "../gate-sim";
import { lessonBySlug } from "./lessons";
import { grade, type GoalResult } from "./run";

export function gradeLesson(slug: string, net: BoardNetlist): Promise<GoalResult[]> {
  return new Promise((resolve) => {
    const here = () => resolve(grade(lessonBySlug(slug)!, net));
    let w: Worker;
    try { w = new Worker(new URL("./grade.worker.ts", import.meta.url), { type: "module" }); } catch { return here(); }
    w.onmessage = (e: MessageEvent<GoalResult[]>) => { resolve(e.data); w.terminate(); };
    w.onerror = () => { w.terminate(); here(); };
    w.postMessage({ slug, net });
  });
}
