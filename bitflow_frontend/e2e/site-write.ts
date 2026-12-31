/**
 * e2e/site-write.ts — for a test that has just changed the database itself, behind the site's back. Visitors are shown
 * saved copies of public pages (lib/public-cache.ts), and only a change made through the site clears them. This makes
 * one, as the signed-in person `session` belongs to: "keep my profile out of search engines", which is the default.
 */
import { request } from "@playwright/test";

export async function changeThroughSite(base: string, session: string): Promise<void> {
  const api = await request.newContext({ baseURL: base, extraHTTPHeaders: { Cookie: `bitflow_session=${session}` } });
  const res = await api.patch("/api/profile", { data: { indexable: false } });
  const said = `${res.status()} ${await res.text()}`;
  await api.dispose();
  if (!res.ok()) throw new Error(`changeThroughSite: ${said}`);
}
