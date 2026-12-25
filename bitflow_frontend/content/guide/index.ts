/** content/guide/index.ts — the user guide's chapters, in reading order. */
import type { Chapter } from "@/lib/guide/types";
import type { PaletteItem } from "@/lib/palette";
import bench from "./bench";
import checks from "./checks";
import cli from "./cli";
import community from "./community";
import cpu from "./cpu";
import editors from "./editors";
import games from "./games";
import interviews from "./interviews";
import lab from "./lab";
import learn from "./learn";
import problems from "./problems";
import publish from "./publish";
import sandbox from "./sandbox";
import settings from "./settings";
import start from "./start";
import studio from "./studio";
import xp from "./xp";

export const CHAPTERS: Chapter[] = [start, sandbox, problems, learn, lab, studio, cpu, games, interviews, xp, community, settings, cli, editors, checks, publish, bench];
/** Every task as something to search (Ctrl+K and /guide). */
export const TASK_ITEMS: PaletteItem[] = CHAPTERS.flatMap((c) => c.tasks.map((t) => ({ id: `guide:${c.slug}.${t.id}`, title: t.title, group: "Guide", href: `/guide/${c.slug}#${t.id}`, hint: c.title, keywords: `how to help ${t.words ?? ""}` })));
