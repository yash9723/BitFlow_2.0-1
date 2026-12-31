/** app/visitor/problems/page.tsx — /problems for someone who isn't signed in, built ahead of time (next.config.js sends them here). Rebuilt when a problem changes (lib/public-cache.ts). */
import ProblemsPage from "@/app/problems/page";

export { metadata } from "@/app/problems/page";
export const dynamic = "force-static";   // no cookies in here, so the page draws what a visitor gets
export default ProblemsPage;
