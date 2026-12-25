/**
 * scripts/tell-search.ts — tells Bing and the other search engines that use IndexNow (indexnow.org) about pages that are new or have changed.
 *   npx tsx scripts/tell-search.ts live compare            says what it would send
 *   npx tsx scripts/tell-search.ts live compare --send     sends it: only our own public addresses, once they're live
 * KEY isn't a secret. It's how they know the message is ours: the site serves it at /<KEY>.txt (public/).
 */
const KEY = "d6545c87eb87c4bc653dbca1ffdb1c54", SITE = "https://bitflowvlsi.com";

void (async () => {
  const args = process.argv.slice(2), paths = args.filter((a) => /^[\w/.-]*$/.test(a) && !a.startsWith("-")).map((a) => `/${a.replace(/^\/+/, "")}`), map = await fetch(`${SITE}/sitemap.xml`).then((r) => r.text());
  if (!paths.length) throw new Error("Which pages? For example: npx tsx scripts/tell-search.ts live compare");
  const urlList = paths.map((p) => `${SITE}${p}`); for (const u of urlList) if (!map.includes(`<loc>${u}</loc>`)) throw new Error(`${u} isn't in the live sitemap. Is it live, and meant to be found?`);
  if ((await fetch(`${SITE}/${KEY}.txt`).then((r) => (r.ok ? r.text() : ""))).trim() !== KEY) throw new Error("The site doesn't serve the key yet.");
  if (!args.includes("--send")) return console.log("would send:", urlList.join(" "));
  const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }) });
  console.log(r.status === 200 || r.status === 202 ? "sent:" : `refused (${r.status}):`, urlList.join(" ")); if (!r.ok) process.exitCode = 1;
})().catch((e: Error) => { console.error(e.message); process.exitCode = 1; });
