/**
 * app/layout.tsx — Root layout
 *
 * In Next.js App Router, layout.tsx wraps every page.
 * This root layout:
 *   • Sets <html> and <body> attributes.
 *   • Applies CSS font variables.
 *   • Sets page metadata (title, description, viewport).
 *   • Imports globals.css (once, at the root).
 *
 * It does NOT add any visible UI — that lives in page.tsx.
 */

import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/hooks/useAuth";
import PageViewTracker from "@/components/PageViewTracker";
import SimulatorWakeNotice from "@/components/SimulatorWakeNotice";
import CommandPalette from "@/components/CommandPalette";
import Analytics from "@/components/Analytics";
import ConsentGate from "@/components/ConsentGate";
import SiteNotice from "@/components/SiteNotice";
import { NavDrawer } from "@/components/SiteHeader";
import MockBanner from "@/components/MockBanner";
import LockedMode from "@/components/LockedMode";
import { inter, mono, pixel, term } from "@/lib/fonts";
import CelebrationProvider from "@/components/pixel/CelebrationProvider";
import { OPERATOR, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL, jsonLd } from "@/lib/site";
import LessonSync from "@/components/LessonSync";
import { SAME_AS } from "@/lib/socials";
import SiteChrome from "@/components/SiteChrome";
import FeedbackWidget from "@/components/feedback/FeedbackWidget";
import TourLoader from "@/components/guide/TourLoader";
import ThemeSync from "@/components/ThemeSync";
import PwaRegister from "@/components/PwaRegister";
import { SITE_SKINS } from "@/lib/prefs";
import "./globals.css";

// ─────────────────────────────────────────────────────────────────────────────
// Metadata — affects <head> on every page
// ─────────────────────────────────────────────────────────────────────────────

// Favicon and Apple touch icon come from app/icon.png and app/apple-icon.png,
// the social preview from app/opengraph-image.tsx (Next.js file conventions).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title:        { default: `${SITE_NAME} — ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description:  SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // Every page names itself (its path, no query string) as canonical unless it sets its own, so
  // ?tab=, ?next= and similar variants don't show up in Search Console as duplicates.
  alternates:   { canonical: "./" },
  openGraph: {
    type:        "website",
    siteName:    SITE_NAME,
    title:       `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url:         "/",
  },
  twitter: {
    card:        "summary_large_image",
    title:       `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  // Ownership checks: set GOOGLE_SITE_VERIFICATION to the token from Search Console, BING_SITE_VERIFICATION to the one from Bing Webmaster Tools
  verification: { ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}), ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}) },
};

/** Organization and WebSite structured data (schema.org), on every page. */
const SITE_SCHEMA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/bitflow_logo_2.png`,
      description: SITE_DESCRIPTION,
      parentOrganization: { "@type": "Organization", name: OPERATOR },
      sameAs: SAME_AS,
    },
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: SITE_URL, name: SITE_NAME, description: SITE_TAGLINE, publisher: { "@id": `${SITE_URL}/#organization` } },
  ],
};

/**
 * Runs in <head> before anything is drawn: the stored site theme and accent (lib/prefs.ts, kept in localStorage by
 * hooks/usePrefs.ts), allow-listed, onto <html>, so a light page never flashes dark. components/ThemeSync.tsx
 * keeps them current afterwards. Without it (or with junk stored) the page is the original dark + phosphor.
 */
// lib/prefs.ts resolveTheme, inlined: data-theme (tone), data-skin (named theme) and data-accent before the first paint.
const SKIN_TONES = JSON.stringify(Object.fromEntries(Object.entries(SITE_SKINS).map(([k, v]) => [k, v.tone])));
const THEME_SCRIPT = `try{var S=${SKIN_TONES},p=JSON.parse(localStorage.getItem("bitflow_prefs")||"{}"),t=p.siteTheme,a=p.siteAccent,d=document.documentElement;if(S.hasOwnProperty(t)){d.dataset.skin=t;t=S[t]}else if(t==="system")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";d.dataset.theme=t==="light"?"light":"dark";d.dataset.accent=a==="amber"||a==="cyan"||a==="magenta"?a:"phosphor"}catch(e){}`;

export const viewport: Viewport = {
  width:        "device-width",
  initialScale: 1,
  // No maximumScale: people must be able to pinch-zoom. iOS input-focus zoom is
  // avoided instead by 16px form text on small screens (globals.css).
};

// ─────────────────────────────────────────────────────────────────────────────
// Layout component
// ─────────────────────────────────────────────────────────────────────────────

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT sets data-theme and data-accent before React hydrates.
    <html lang="en" className={`h-full ${inter.variable} ${mono.variable} ${pixel.variable} ${term.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="h-full overflow-y-auto bg-void text-bright font-mono antialiased">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(SITE_SCHEMA) }} />
        <AuthProvider>
          <ThemeSync />
          <CelebrationProvider><LockedMode>{children}</LockedMode></CelebrationProvider>
          <SiteChrome>
            <PageViewTracker />
            <SimulatorWakeNotice />
            <CommandPalette />
            <Analytics />
            <SiteNotice />
            <NavDrawer />
            <MockBanner />
            <LessonSync />
            <ConsentGate />
            <FeedbackWidget />
            <TourLoader />
          </SiteChrome>
        </AuthProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
