/** lib/chip/id.ts — a learner's tile always has the same id, so taking it off and adding another doesn't shed its reports. Server only. */
import { createHash } from "node:crypto";

export const tileId = (userId: string) => createHash("sha256").update(`chip-tile:${userId}`).digest("hex").slice(0, 24);
