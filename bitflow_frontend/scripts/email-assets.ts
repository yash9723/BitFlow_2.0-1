/**
 * scripts/email-assets.ts — draws the still pieces of the email's die frame into public/email/:
 * the left and right pad columns (tiled down the sides), the bottom of the die, and the faint cell rows behind
 * the text. Same renderer as the animated headers, so the edges line up. Run: npm run email:assets
 */
import { writeFileSync } from "fs";
import { join } from "path";
import { bottomStrip, cellTile, edgeTile, topStrip } from "../lib/email-art/scenes";
import { encode } from "../lib/email-art/gif";

const dir = join(__dirname, "..", "public", "email");
const files = { "edge-l.gif": edgeTile(false), "edge-r.gif": edgeTile(true), "top.gif": topStrip(), "bottom.gif": bottomStrip(), "cells.gif": cellTile() };
for (const [name, r] of Object.entries(files)) {
  const bytes = encode([r]);
  writeFileSync(join(dir, name), bytes);
  console.log(name, `${r.w * 2}x${r.h * 2}`, bytes.length, "bytes");
}
