/**
 * scripts/email-art.check.ts — the email header art (lib/email-art) and its route (app/api/email/art):
 * same data → same bytes; the first and last frames are the complete still picture; every scene stays small;
 * the route draws only what was signed, and refuses oversized or malformed data.
 */
import assert from "node:assert/strict";
import { encodeAvatar, defaultAvatar } from "../lib/avatar";
import { SCENES, cleanData, frames, scene, type ArtData } from "../lib/email-art/scenes";
import { sceneGif } from "../lib/email-art/gif";
import { I } from "../lib/email-art/raster";

process.env.CRON_SECRET = "x".repeat(32);
delete process.env.EMAIL_SECRET;

const a = encodeAvatar(defaultAvatar("someone"));
const DATA: Record<string, ArtData> = {
  verify: {}, welcome: { a }, digest: { a, n: 12, u: 3, p: 2, c: 1, w: "WK49" },
  streak: { n: 4, d: ["off", "off", "on", "on", "on", "on", "due"] }, notify: { n: 5, e: ["star", "fork", "follow", "comment", "star"] },
};

for (const k of SCENES) {
  const s = scene(k, DATA[k]);
  const g1 = sceneGif(s), g2 = sceneGif(scene(k, DATA[k]));
  assert.ok(Buffer.from(g1).equals(Buffer.from(g2)), `${k}: same data, same bytes`);
  assert.ok(g1.length < 200_000, `${k}: ${g1.length} bytes is over budget`);
  assert.equal(String.fromCharCode(...g1.slice(0, 6)), "GIF89a");
  const fr = frames(s);
  assert.ok(Buffer.from(fr[0].px).equals(Buffer.from(fr[fr.length - 1].px)), `${k}: ends on the still picture`);
  assert.ok(fr.some((f) => !Buffer.from(f.px).equals(Buffer.from(fr[0].px))), `${k}: something moves`);
}

// The still picture carries the numbers: the streak's lit segments are in frame 0.
{
  const lit = (n: number) => frames(scene("streak", { n, d: ["on", "on", "on", "on", "on", "on", "due"] }))[0].px.filter((c) => c === I.phos).length;
  assert.ok(lit(88) > lit(11), "more segments lit for 88 than 11");
}

// cleanData keeps only what it should.
assert.deepEqual(cleanData({ n: 1e9, w: "<b>", e: ["star", "evil"], a: "nope", x: 1 }), { n: 999, e: ["star"] });
assert.deepEqual(cleanData(null), {});

// The route: signed data only.
(async () => {
  const { GET } = await import("../app/api/email/art/route");
  const { artUrl, artSig } = await import("../lib/email");
  const url = artUrl("digest", DATA.digest);
  assert.ok(!url.includes("someone"), "no names in the URL");
  const ok = await GET(new Request(url));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "image/gif");
  assert.match(ok.headers.get("cache-control") ?? "", /immutable/);
  const bad = new URL(url); bad.searchParams.set("s", "A".repeat(22));
  assert.equal((await GET(new Request(bad))).status, 404, "wrong signature");
  const other = new URL(url); other.searchParams.set("k", "streak");
  assert.equal((await GET(new Request(other))).status, 404, "a signature is for one scene");
  const big = Buffer.from(JSON.stringify({ w: "x".repeat(700) })).toString("base64url");
  assert.equal((await GET(new Request(`https://x/api/email/art?k=digest&d=${big}&s=${artSig("digest", big)}`))).status, 404, "oversized");
  const junk = Buffer.from("not json").toString("base64url");
  assert.equal((await GET(new Request(`https://x/api/email/art?k=digest&d=${junk}&s=${artSig("digest", junk)}`))).status, 404, "malformed");
  process.env.CRON_SECRET = "";
  assert.equal((await GET(new Request(url))).status, 404, "no key, no pictures");
  console.log("email-art.check: ok");
})().catch((e) => { console.error(e); process.exit(1); });
