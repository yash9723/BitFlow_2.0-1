/** e2e/share.spec.ts — what a site that's given one of our links sees: a title, an address and a picture that is really there. */
import { expect, test, type APIRequestContext } from "@playwright/test";

const seen = async (request: APIRequestContext, path: string) => {
  const r = await request.get(path), html = await r.text(), of = (name: string) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1].replace(/&amp;/g, "&").replace(/&#x27;/g, "'") ?? null;
  return { status: r.status(), title: of("og:title"), url: of("og:url"), image: of("og:image"), twitter: of("twitter:image") };
};
const PAGES: Record<string, RegExp> = {
  "/": /opengraph-image/, "/problems": /opengraph-image$/, "/studio": /opengraph-image$/, "/chip": /share\/chip$/, "/chip/how": /share\/chip$/, "/chip?tile=house-scanner": /share\/tile\/house-scanner$/, "/sumo": /share\/sumo\//,
  "/sumo/watch/house-quicksilver/house-bulldozer": /share\/sumo\/house-quicksilver\/house-bulldozer$/, "/core": /share\/core$/, "/live": /share\/live$/, "/famous-bugs": /share\/famous-bugs$/, "/catch": /share\/catch$/, "/fab": /share\/fab$/, "/firmware": /share\/firmware$/, "/scripts": /share\/scripts$/, "/analog": /share\/analog$/, "/famous-bugs/pentium-division": /share\/famous-bugs\/pentium-division$/, "/famous-bugs/wire-telescope": /share\/famous-bugs\/wire-telescope$/, "/core/race/house-single/house-pipeline": /share\/race\/house-single\/house-pipeline$/, "/wave": /share\/wave$/, "/wave/1": /share\/wave\/1$/, "/lab/bench": /bench-share\.jpg$/,
};

test("every shared page has a picture of its own thing", async ({ request }) => {
  const pictures = new Set<string>();
  for (const [path, want] of Object.entries(PAGES)) { const s = await seen(request, path); expect(s.status, path).toBe(200); expect(s.image, path).toMatch(want); expect(s.twitter, path).toMatch(want); pictures.add(new URL(s.image!).pathname); }
  const tile = await seen(request, "/chip?tile=house-scanner"); expect(tile.title).toBe("Scanner on the Living Chip · BitFlow"); expect(tile.url).toMatch(/\/chip\?tile=house-scanner$/);
  expect((await seen(request, "/sumo/watch/house-quicksilver/house-bulldozer")).title).toMatch(/^Quicksilver against Bulldozer/);
  expect((await seen(request, "/chip?tile=nobody")).title).toBe("The Living Chip · BitFlow");
  for (const gone of ["/share/tile/nobody", "/share/wave/99999", "/share/x"]) expect((await request.get(gone)).status(), gone).toBe(404);

  test.skip(process.platform === "win32", "Next 14 can't draw pictures on Windows: it builds its font's path wrongly");
  for (const p of pictures) { const r = await request.get(p), body = await r.body(); expect(r.status(), p).toBe(200); expect(r.headers()["content-type"], p).toMatch(/^image\/(png|jpeg)/); expect(body.length, p).toBeGreaterThan(15_000); if (p.startsWith("/share/")) expect(r.headers()["cache-control"], p).toBe("public, max-age=3600, s-maxage=3600"); }
});
