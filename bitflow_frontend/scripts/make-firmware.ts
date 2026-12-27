/**
 * scripts/make-firmware.ts : compiles the example programs of /firmware (lib/firmware/examples.json) and the answers its check uses (scripts/firmware/built.json), with the simulator at
 * BACKEND_URL. Run it after changing a program, api/firmware or api/routes/firmware.py; scripts/firmware.check.ts notices if you forget.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { firmwareOnBackend } from "@/lib/backend";
import { EXAMPLES } from "@/lib/firmware/examples";
import type { BuildAnswer } from "@/lib/firmware/image";
import { TASKS } from "@/lib/firmware/tasks";
import { BROKEN, ENDS, RIGHT, WRONG } from "./firmware/programs";

/** Everything a program is made of besides its own text. */
export const kitHash = () => { const dir = join(__dirname, "../../api/firmware"), h = createHash("sha256"); for (const f of [...readdirSync(dir).filter((x) => /\.(py|c|h|S|ld)$/.test(x)).sort().map((x) => join(dir, x)), join(dir, "../routes/firmware.py")]) h.update(readFileSync(f, "utf8").replace(/\r/g, "")); return h.digest("hex").slice(0, 16); };
export const sourceHash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

async function build(source: string, name: string, bytes = false) { const { status, data } = await firmwareOnBackend(source, bytes), a = data as BuildAnswer; if (status !== 200 || !a.ok) throw new Error(`${name}: ${JSON.stringify(data).slice(0, 400)}`); if (a.messages.length && (!name.includes("/") || name.startsWith("start/"))) throw new Error(`${name} has a warning: ${JSON.stringify(a.messages)}`); return { of: sourceHash(source), code: a.code, rom: a.rom, size: a.size, lines: a.lines }; }
if (process.argv[1]?.includes("make-firmware")) void (async () => {
  const kit = kitHash(), examples: Record<string, unknown> = {}, answers: Record<string, unknown> = {}; for (const e of EXAMPLES) examples[e.id] = await build(e.source, e.id);
  const list: [string, string][] = [["ends", ENDS], ...TASKS.map((t): [string, string] => [`start/${t.id}`, t.start]), ...Object.entries(RIGHT), ...Object.entries(WRONG).flatMap(([id, l]) => l.map(([c], i): [string, string] => [`${id}/${i}`, c])), ...BROKEN.map(([c], i): [string, string] => [`broken/${i}`, c])];
  for (const [name, source] of list) { const { lines, ...b } = await build(source, name); void lines; answers[name] = b; } for (const e of EXAMPLES) { const { lines, ...b } = await build(e.source, e.id, true); void lines; answers[`bytes/${e.id}`] = b; }
  writeFileSync("lib/firmware/examples.json", JSON.stringify({ kit, built: examples })); writeFileSync("scripts/firmware/built.json", JSON.stringify({ kit, built: answers })); console.log(Object.keys(examples).length, "examples,", Object.keys(answers).length, "answers", kit);
})().catch((e) => { console.error(e.message); process.exit(1); });
