/** app/visitor/live/page.tsx — /live for someone who isn't signed in, built ahead of time (next.config.js sends them here; the address stays /live). */
import LivePage from "@/app/live/page";

export { metadata } from "@/app/live/page";
export const dynamic = "force-static";   // no cookies in here, so the page draws what a visitor gets
export default LivePage;
