/**
 * lib/guide/types.ts — the user guide's steps. Each is written once (content/guide/<chapter>.ts) and used three ways: as text with a
 * screenshot (app/guide), as a tour on the real page (components/guide/Tour.tsx), and as a test (e2e/guide.spec.ts), which also takes
 * the screenshots. So a renamed button fails a test instead of leaving the guide wrong.
 */

/** A control as people know it: what it is and what it's called. `text` is for things that aren't controls. */
export type Target = { role: Role; name: string; exact?: boolean } | { text: string; exact?: boolean };
export type Role = "button" | "link" | "textbox" | "searchbox" | "spinbutton" | "combobox" | "slider" | "tab" | "heading" | "switch" | "checkbox" | "radio" | "img" | "region" | "menuitem" | "dialog";

export interface Step {
  /** What to do, or what to look at. Text may use **bold** and `code`. */
  say: string;
  /** Code to copy, shown under the sentence. */
  code?: string;
  /**
   * A command to type in a terminal, or several, one a line. The test really runs them, each task in a folder of its own that starts
   * empty, signed in to the site it tests.
   */
  run?: string;
  /** A file to download, in public/downloads. */
  get?: string;
  /** What the command answers. The test looks for every line of it; a line that says … stands for more. */
  prints?: string;
  /** The number the command ends with, when it isn't 0: 1 if something didn't pass. */
  exit?: number;
  /** A file to make in that folder, and what goes in it. Without a text it's the reader's own work (e2e/guide/<chapter>.code.ts). */
  file?: [name: string, text?: string];
  /** Left out: only words, such as something that takes a while. */
  at?: Target;
  /**
   * What the reader does there. Left out: only look. `press` is a key; `edit` replaces some code in whichever editor has it. The test
   * types the values given here ({name} and {email} become new ones), and people type their own. `code` is an answer the reader works
   * out: the test has its own (e2e/guide/<chapter>.code.ts), so it isn't sent to browsers.
   */
  do?: "click" | { fill: string } | { choose: string } | { press: string } | { edit: [from: string, to: string] } | "code";
  /** The browser's own box that follows: part of what it says, and what the test types in it. */
  browser?: { asks: string; answer?: string };
  /** What's there afterwards. The tour waits for it, and the test insists on it. */
  see?: Target;
  /** Take a picture before the step is done, or of what it leads to (`see`). */
  shot?: true | "after";
  /** How much of the page is in the picture at least, across. 860 if not given. */
  wide?: number;
  /** And how much of it from top to bottom. 400 if not given. */
  tall?: number;
  /** Why the test only checks that the control is there and doesn't use it. */
  untested?: string;
}
export interface Task {
  id: string;
  title: string;
  /** The page it happens on. */
  page: string;
  who: "visitor" | "learner";
  why?: string;
  /** Other words people might search for. */
  words?: string;
  /** Needs the simulation server. GitHub's run has it; a run on a PC without it skips the task. */
  server?: true;
  /** Needs something to be there first, such as a class to join: e2e/guide/<chapter>.setup.ts makes it, given the task and the learner's name. */
  setup?: true;
  steps: Step[];
  /** What can go wrong, in the reader's words. */
  trouble?: { q: string; a: string }[];
}
/** `part` is a heading above the chapter in the contents, for it and the ones after it. */
export interface Chapter { slug: string; title: string; about: string; part?: string; tasks: Task[] }

export const shotOf = (chapter: string, task: string, step: number) => `/guide/${chapter}/${task}-${step + 1}.webp`;
/** Pages where answers count against a clock: no tours and no help button. A locked session anywhere else counts too (LockedMode). */
export const GRADED = /^\/(contests\/|interview\/mock|skills)/;
/** Is there anything on a page to point at? A task that's all in a terminal has no tour. */
export const hasTour = (task: Task) => task.steps.some((s) => s.at);
/** The address that starts a task's tour, or of its text when it has none. */
export const tourOf = (chapter: string, task: Task) => !hasTour(task) ? `/guide/${chapter}#${task.id}` : `${task.page}${task.page.includes("?") ? "&" : "?"}guide=${chapter}.${task.id}`;
