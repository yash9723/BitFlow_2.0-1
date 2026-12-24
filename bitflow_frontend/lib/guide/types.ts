/**
 * lib/guide/types.ts — the user guide's steps. Each is written once (content/guide/<chapter>.ts) and used three ways: as text with a
 * screenshot (app/guide), as a tour on the real page (components/guide/Tour.tsx), and as a test (e2e/guide.spec.ts), which also takes
 * the screenshots. So a renamed button fails a test instead of leaving the guide wrong.
 */

/** A control as people know it: what it is and what it's called. `text` is for things that aren't controls. */
export type Target = { role: Role; name: string; exact?: boolean } | { text: string };
export type Role = "button" | "link" | "textbox" | "combobox" | "tab" | "heading" | "switch" | "checkbox" | "img" | "region";

export interface Step {
  /** What to do, or what to look at. Text may use **bold** and `code`. */
  say: string;
  at: Target;
  /** What the reader does there. Left out: only look. */
  do?: "click" | { fill: string } | { choose: string };
  /** What's there afterwards. The tour waits for it, and the test insists on it. */
  see?: Target;
  /** Take a picture before the step is done, or of what it leads to (`see`). */
  shot?: true | "after";
}
export interface Task {
  id: string;
  title: string;
  /** The page it happens on. */
  page: string;
  who: "visitor" | "learner";
  why?: string;
  steps: Step[];
  /** What can go wrong, in the reader's words. */
  trouble?: { q: string; a: string }[];
}
export interface Chapter { slug: string; title: string; about: string; tasks: Task[] }

export const shotOf = (chapter: string, task: string, step: number) => `/guide/${chapter}/${task}-${step + 1}.webp`;
/** The address that starts a task's tour. */
export const tourOf = (chapter: string, task: Task) => `${task.page}${task.page.includes("?") ? "&" : "?"}guide=${chapter}.${task.id}`;
