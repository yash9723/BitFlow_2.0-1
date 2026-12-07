"use client";
/**
 * components/ProfileView.tsx — a learner's profile, laid out like a datasheet: the header (components/profile/
 * ProfileHeader.tsx), a key-specifications strip, then numbered sections with a contents rail (components/profile/
 * sections.tsx). The same page is /u/<username> for visitors and /profile for the owner, who gets Edit profile and
 * "View as visitor" (the page exactly as others see it). Settings live at /settings (app/profile/page.tsx
 * sends old /profile#settings and #security links there).
 */

import { useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import ShareButtons from "@/components/ShareButtons";
import ReportButton from "@/components/ReportButton";
import FollowButton from "@/components/FollowButton";
import Readme from "@/components/Readme";
import ProfileHeader from "@/components/profile/ProfileHeader";
import { Activity, Badges, Credentials, KeySpecs, OwnerPrompt, Section, SectionRail, Solving, Work, hasCredentials, hasWork, type SectionDef } from "@/components/profile/sections";
import { useAuth } from "@/hooks/useAuth";
import type { ProfileData } from "@/lib/profile";

export { companionMood, monthTotals } from "@/components/profile/sections";

const pill = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12px] transition-colors";

export default function ProfileView({ data, own: isOwner, reportable, hiddenNotice, following }: { data: ProfileData; own: boolean; reportable?: boolean; hiddenNotice?: boolean; following?: boolean }) {
  const { user: me } = useAuth();
  const [asVisitor, setAsVisitor] = useState(false);
  const [followers, setFollowers] = useState(data.social.followers);
  const own = isOwner && !asVisitor;
  const { look, avatar, photo } = data.identity;
  const name = data.user.username;

  const actions = isOwner ? (
    <>
      <Link href="/settings/profile" className={`${pill} border-phosphor/50 text-phosphor hover:bg-phosphor/10`}>Edit profile</Link>
      <button type="button" aria-pressed={asVisitor} onClick={() => setAsVisitor((v) => !v)}
              className={`${pill} ${asVisitor ? "border-info/60 text-info bg-info/10" : "border-rim text-ghost hover:text-bright"}`}>
        {asVisitor ? "Back to your view" : "View as visitor"}
      </button>
    </>
  ) : (
    <>
      {following !== undefined && <FollowButton username={name} following={following} onCount={setFollowers} />}
      {data.publicProfile && <ShareButtons path={`/u/${name}`} text={`${name} on BitFlow`} />}
      {reportable && <ReportButton kind="user" refId={name} />}
    </>
  );

  const sections: SectionDef[] = [];
  if (look.readme) {
    sections.push({ id: "readme", title: "README", aside: <span className="font-mono">{name}/README.md</span>,
      body: <div className="rounded-xl border border-rim bg-pit px-6 py-5"><Readme md={look.readme} /></div> });
  } else if (own && !me?.minor) {
    sections.push({ id: "readme", title: "README",
      body: <OwnerPrompt href="/settings/profile#look" cta="Write one in Settings →">No README yet. Tell visitors what you build and what you are learning.</OwnerPrompt> });
  }
  if (hasWork(data.identity)) {
    sections.push({ id: "work", title: data.identity.pinned.length ? "Pinned work" : "Work", body: <Work identity={data.identity} own={own} /> });
  } else if (own) {
    sections.push({ id: "work", title: "Work",
      body: <OwnerPrompt href="/explore" cta="Go to Explore →">Nothing public yet. Share a design or publish an IP block, then pin it here.</OwnerPrompt> });
  }
  sections.push({ id: "activity", title: "Activity", body: <Activity data={data} /> });
  sections.push({ id: "solving", title: "Problem solving", aside: `${data.totalSolved} of ${data.totalProblems}`, body: <Solving data={data} own={own} /> });
  if (hasCredentials(data, own)) sections.push({ id: "credentials", title: "Certificates and skills", body: <Credentials data={data} own={own} /> });
  sections.push({ id: "badges", title: "Badges", aside: `${data.badges.filter((b) => b.earned).length} of ${data.badges.length} earned`, body: <Badges badges={data.badges} /> });

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-24 space-y-6">
        {hiddenNotice && (
          <p className="rounded-lg border border-danger/40 bg-danger/5 px-3 py-2 text-[12px] text-danger">
            Hidden from others: this profile was reported. An admin will review it.
          </p>
        )}
        {asVisitor && (
          <p role="status" className="rounded-lg border border-info/40 bg-info/5 px-4 py-2.5 text-[12.5px] text-info">
            {data.publicProfile
              ? "You are seeing your profile the way visitors see it."
              : <>Your profile is private, so visitors get a &quot;not found&quot; page. This is what they would see once you <Link href="/settings/privacy" className="underline">make it public</Link>.</>}
          </p>
        )}

        <ProfileHeader data={data} avatar={avatar} photo={photo} look={look} actions={actions} />
        <KeySpecs data={data} own={own} followers={followers} />

        <div className="grid grid-cols-1 lg:grid-cols-[168px_minmax(0,1fr)] gap-x-10 pt-6">
          <SectionRail sections={sections} accent={look.accent} />
          <div className="space-y-14 min-w-0">
            {sections.map((s, i) => <Section key={s.id} n={i + 1} def={s} accent={look.accent} />)}
          </div>
        </div>
      </main>
    </div>
  );
}
