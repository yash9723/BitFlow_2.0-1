/** content/guide/index.ts — the user guide's chapters, in reading order. */
import type { Chapter } from "@/lib/guide/types";
import type { PaletteItem } from "@/lib/palette";
import sandbox from "./sandbox";
import start from "./start";

export const CHAPTERS: Chapter[] = [start, sandbox];
/** Every task as something to search (Ctrl+K and /guide). */
export const TASK_ITEMS: PaletteItem[] = CHAPTERS.flatMap((c) => c.tasks.map((t) => ({ id: `guide:${c.slug}.${t.id}`, title: t.title, group: "Guide", href: `/guide/${c.slug}#${t.id}`, hint: c.title, keywords: `how to help ${t.words ?? ""}` })));
