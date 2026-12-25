/** scripts/guide-hash.ts — one number for everything in the user guide's PDF, so guide.check.ts can tell when it's older than the guide. */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CHAPTERS } from "@/content/guide";
import { LIMITS, MESSAGES, WORDS } from "@/content/guide/reference";
import { SHEET } from "@/lib/shortcuts";

export function guideHash(): string {
  const root = join(__dirname, ".."), h = createHash("sha256").update(JSON.stringify([CHAPTERS, LIMITS, MESSAGES, WORDS, SHEET])), pictures = join(root, "public/guide");
  for (const dir of readdirSync(pictures).sort()) for (const f of readdirSync(join(pictures, dir)).sort()) h.update(`${dir}/${f}`).update(readFileSync(join(pictures, dir, f)));
  for (const f of ["app/guide/print/page.tsx", "components/guide/TaskSteps.tsx", "components/guide/Reference.tsx"]) h.update(readFileSync(join(root, f), "utf8").replace(/\r/g, ""));
  return h.digest("hex").slice(0, 16);
}
