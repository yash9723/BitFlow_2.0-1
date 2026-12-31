/** app/visitor/problems/[slug]/page.tsx — a problem for someone who isn't signed in: its text, or the way to sign in when guests can't read it. Built ahead of time (next.config.js sends them here). */
import GuestOrGate from "@/app/problems/[slug]/layout";
import { problemIndex } from "@/lib/problem-index";

export { generateMetadata } from "@/app/problems/[slug]/layout";
export const dynamic = "force-static";   // no cookies in here, so the layout draws what a guest gets
/** The ones a guest can read; any other address is built when somebody first asks for it. */
export const generateStaticParams = async () =>
  (await problemIndex().catch(() => [])).filter((q) => !q.archived && !q.unlockAfter && q.learningLevel !== "Arena").map((q) => ({ slug: q.slug }));
export default function Page({ params }: { params: { slug: string } }) { return <GuestOrGate params={params}>{null}</GuestOrGate>; }
