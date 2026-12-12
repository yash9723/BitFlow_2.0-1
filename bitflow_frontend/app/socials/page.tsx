/**
 * app/socials/page.tsx — where to find BitFlow (lib/socials.ts), a way to share it, and the community on the site
 * itself: people search, shared designs, and (signed in) your own followers.
 */
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import SocialLinks from "@/components/SocialLinks";
import ShareButtons from "@/components/ShareButtons";
import { getSessionUser } from "@/lib/auth-utils";
import { SITE_NAME, pageMeta } from "@/lib/site";

export const metadata = pageMeta("/socials", "Socials",
  "Follow BitFlow on WhatsApp, Instagram and LinkedIn, share it with a friend, and find people learning hardware design on BitFlow.");

export default async function SocialsPage() {
  const me = await getSessionUser().catch(() => null);
  const community = [
    { href: "/search", title: "Find people", blurb: "Search learners by name and follow them to see what they build." },
    { href: "/explore", title: "Explore designs", blurb: "Open, run and fork the designs people shared." },
    ...(me ? [{ href: `/u/${encodeURIComponent(me.username)}/followers`, title: "Your followers", blurb: "Who follows you, and who you follow back." }]
           : [{ href: "/login?mode=register", title: "Make a profile", blurb: "Share your designs and follow other learners. It's free." }]),
  ];

  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-5xl mx-auto px-6 pt-20 pb-16 space-y-16">
        <header>
          <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Socials</p>
          <h1 className="mt-3 font-serif text-[40px] sm:text-[52px] leading-[1.05] max-w-[18ch]">Follow {SITE_NAME}, wherever you are.</h1>
          <p className="mt-5 text-[16px] leading-relaxed text-pale max-w-[56ch]">News, releases and a community of people learning chip design. Pick the place that suits you.</p>
        </header>

        <section aria-labelledby="acc-h" className="space-y-4">
          <h2 id="acc-h" className="font-term text-[11px] uppercase tracking-[0.18em] text-dim">Our accounts</h2>
          <SocialLinks variant="cards" />
        </section>

        <section aria-labelledby="com-h" className="space-y-4">
          <h2 id="com-h" className="font-term text-[11px] uppercase tracking-[0.18em] text-dim">The community on {SITE_NAME}</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-px rounded-xl border border-rim bg-rim overflow-hidden">
            {community.map((c) => (
              <li key={c.href} className="bg-void">
                <Link href={c.href} className="group block h-full px-5 py-4 hover:bg-pit/60 transition-colors">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-[15px] font-semibold text-bright group-hover:text-phosphor">{c.title}</span>
                    <span aria-hidden className="text-dim group-hover:text-phosphor">→</span>
                  </span>
                  <span className="mt-1 block text-[13.5px] leading-relaxed text-ghost">{c.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="share-h" className="rounded-xl border border-rim bg-pit/40 p-6 space-y-3">
          <h2 id="share-h" className="text-[17px] font-semibold">Know someone learning Verilog?</h2>
          <p className="text-[14px] text-ghost">Send them BitFlow.</p>
          <ShareButtons path="/" text={`${SITE_NAME}: learn Verilog by building hardware, in your browser`} />
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
