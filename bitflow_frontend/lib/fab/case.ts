/** lib/fab/case.ts — what the page sees of a case on /fab: some wafers, what was done to them, and who might be to blame (lib/fab/cases.ts has the answers and stays on the server). */
import { places } from "./wafer";

export const SIDE = 14, TRIES = 3, XP = 30;
/** Where the chips of a case's wafers are, mm from the middle, row by row from the top. */
export const SPOTS = places(SIDE).sort((a, b) => b.y - a.y || a.x - b.x);
export interface Wafer { id: string; /** One entry for each column. */ did: string[]; /** One letter for each spot: "0" works, "1" doesn't. */ map: string }
export interface OpenCase { id: string; n: number; title: string; story: string; /** Things somebody wrote down. */ notes: string[]; columns: string[]; wafers: Wafer[]; question: string; options: string[] }
