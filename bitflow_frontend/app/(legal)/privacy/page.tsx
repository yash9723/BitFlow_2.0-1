/**
 * app/(legal)/privacy/page.tsx — privacy notice under India's Digital Personal Data Protection
 * Act 2023 and DPDP Rules 2025. Keep it in step with what the code actually stores
 * (prisma/schema.prisma, lib/privacy.ts, lib/auth-utils.ts, app/api/analytics,
 * components/Analytics.tsx, app/api/contact, lib/ai-providers.ts). A material change needs
 * a new CONSENT_VERSION in lib/privacy.ts so everyone is asked again.
 */

import Link from "next/link";
import { OPERATOR, SITE_NAME, pageMeta } from "@/lib/site";
import { CONSENT_VERSION, GRIEVANCE_DAYS } from "@/lib/privacy";

export const metadata = pageMeta("/privacy", "Privacy notice",
  `What ${SITE_NAME} keeps about you, why, for how long, and your rights under India's DPDP Act.`);

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy notice</h1>
      <p className="text-ghost text-[12px]">Version {CONSENT_VERSION} · last updated 24 December 2026</p>

      <p>
        {SITE_NAME} is run by {OPERATOR} (&quot;we&quot;), the Data Fiduciary for your personal data under India&apos;s Digital
        Personal Data Protection Act, 2023 (&quot;DPDP Act&quot;). We collect as little as we can, there are no advertising cookies,
        and we never sell your data. When you create an account you agree to the processing described here; you can
        withdraw that agreement at any time by deleting your account.
      </p>

      <h2>What we keep, and why</h2>
      <ul>
        <li><strong>Account:</strong> your username, a salted hash of your password (never the password itself), an optional
          recovery code (also only a hash), and your <em>month and year</em> of birth. <em>Why:</em> to sign you in, and to know
          whether a parent must agree (under 18). We don&apos;t ask for your phone or real name. We do ask for an email address when you sign up (see Email below).</li>
        <li><strong>Google or GitHub sign-in (optional):</strong> if you choose it, Google or GitHub tells us your account ID there,
          and your email address (Google) or login name (GitHub). We use the email or login once, to suggest a username, and
          don&apos;t keep it; we keep only the account ID. <em>Why:</em> to recognise you when you sign in that way. You can
          disconnect it from your profile.</li>
        <li><strong>Your work:</strong> the code you run, submit or enter in the Core League and its results (pass/fail, test output, counterexamples,
          gate counts), lesson progress, XP, streaks, badges, certificates and contest scores. <em>Why:</em> to grade your work,
          save your progress and show it back to you. If you run an AI model on BitFlow Bench, we also
          keep the model&apos;s name and the answers you send. If you enter a robot in Gate Sumo, we keep its code, the gates made
          from it and its results. Only you can see the code.</li>
        <li><strong>Projects and share links:</strong> designs you save, with their history. A design you share is readable by
          anyone with the link.</li>
        <li><strong>Skills and credentials:</strong> skill levels worked out from your graded work, and the credentials we issue
          you (signed, so anyone with a credential&apos;s link can check it; a credential doesn&apos;t contain your username). We can
          revoke a credential, and it then shows as revoked.</li>
        <li><strong>Verified assessments (adults only, only if you start one):</strong> while the timed assessment runs, a
          timeline of your editing: each change with its time, the size of anything you paste, when the window loses focus,
          and your runs. <em>Why:</em> so a reviewer can replay how the solution was written. Large pastes or long absences are
          shown as signals, never as a verdict. The replay is visible to others only if you share it.</li>
        <li><strong>API tokens and check runs:</strong> each token&apos;s name, scopes, when it was last used and a hash of it (never
          the token itself); and for each check run from the <code>bitflow</code> command or the GitHub Action, the files it read,
          its report, and the label and commit it ran for.</li>
        <li><strong>IP library:</strong> a package you publish (its name, description, licence, files and check results) is
          public: anyone can read and import it.</li>
        <li><strong>BitStorm sweeps:</strong> a sweep you save (its design files, testbench, settings and results) is readable by
          anyone with its link.</li>
        <li><strong>Classes:</strong> if you join a class, its teachers see your username and your progress on the class&apos;s
          assignments.</li>
        <li><strong>Public boards:</strong> the leaderboard, contest standings, smallest-design boards, the Silicon Heist board and the Core League show your username, your
          pixel avatar and your scores. Students under 18 appear as &quot;Student&quot; with a short code and a default avatar
          instead; the avatar they draw is shown only to them. BitFlow Bench shows the name of the model you ran, its results and
          your username, under the same rule for students under 18. Gate Sumo shows your username, your pixel avatar, your
          robot&apos;s weight and results, and replays of its bouts: how it moved and what its sensors and motors did, never its
          code. Students under 18 appear as &quot;Student&quot; with a short code.</li>
        <li><strong>Living Chip:</strong> the Living Chip is optional. If you add a tile, we keep its code, its finished layout and
          when you added it. Everyone can see the tile&apos;s name, your username, its cells and how they are wired. If
          you&apos;re under 18, others see &quot;Student&quot; with a short code instead of both names. Your code is not shown, but someone could work out what your
          circuit does. You can remove your tile at any time, and anyone can report one.</li>
        <li><strong>Public profile (off by default, never for under-18s):</strong> if you switch it on, anyone can see your stats,
          badges and certificates at its link, together with the bio, links, pinned work, banner, status and README you choose
          to add and the designs you publish as repos (their code, README, description and topics). Search engines may list the
          page and your repos unless you switch that off in your privacy settings. Switching the profile off hides all of it.</li>
        <li><strong>Profile photo (adults only, optional):</strong> if you upload one, we keep only the 256&times;256 crop you make
          in your browser, with the camera&apos;s location data removed. Others see it on your profile and beside your name only
          while your profile is public. Students under 18 can&apos;t upload one. Anyone can report a photo, and an admin can
          remove it. Remove it yourself at any time in Settings &rarr; Profile; it is deleted at once.</li>
        <li><strong>Comments</strong> you post on solved problems, visible to other solvers.</li>
        <li><strong>Stars and follows:</strong> the repos and IP blocks you star and the people you follow. Star and follower
          counts are public. Lists of followers and following name only people whose own profile is public; students under 18
          are counted but never named.</li>
        <li><strong>Activity:</strong> while your profile is public, people who follow you see in their feed when you publish or
          update a repo, publish an IP block, earn a certificate or credential, or first solve an Arena problem. Nothing is
          recorded while your profile is private, or for students under 18.</li>
        <li><strong>Notifications:</strong> when someone follows you, or stars, forks or comments on your work, we keep a note
          for you. It names them only while their profile is public, and never if they are under 18 (&quot;Someone&quot;
          instead).</li>
        <li><strong>Repo comments</strong> you post on public repos (18 and over only), visible to anyone who can see the repo.
          The repo&apos;s owner and admins can remove them; reports on them work like reports on problem comments.</li>
        <li><strong>Editor settings:</strong> your editor and Sandbox preferences (theme, font, waveform colour and similar),
          kept in your browser and, when you&apos;re signed in, with your account so they follow you to other devices.</li>
        <li><strong>Email:</strong> you give an address when you sign up (accounts made earlier may not have one). We keep it,
          whether you confirmed it, which
          emails you get (a one-time welcome message and the weekly digest once you confirm the address; the daily summary of
          notifications and the streak reminder only if you switch them on) and the day each was last sent.
          You can use {SITE_NAME} before confirming it. If you&apos;re under 18, nothing is sent to it until a parent agrees.
          We use it only for those emails and the confirmation link, never for anything else. Every email has an unsubscribe link,
          and you can change or remove the address in your settings.</li>
        <li><strong>Device notifications (optional):</strong> if you switch on notifications on a device, we keep that
          device&apos;s push address so we can send streak reminders, league results and contest starts. Switch them off in
          settings or your browser at any time; the address is deleted. Never for under-18s without a parent&apos;s consent.</li>
        <li><strong>Weekly leagues:</strong> your weekly XP and rank are shown to the 29 others in your league. Under-18s and
          private profiles appear as &quot;a learner&quot;. You can leave leagues in settings.</li>
        <li><strong>Invites:</strong> if you sign up through someone&apos;s invite link, we note who invited you. They see only how many
          people joined with their link and how many solved a problem, never who.</li>
        <li><strong>Reports</strong> you make about a repo, shared design or profile: what you reported, your reason and when,
          so an admin can review it. The person you reported isn&apos;t told who reported them.</li>
        <li><strong>Pages you visit while signed in:</strong> the page address and the time, kept 90 days, so our staff can look
          into abuse reports and help with support requests. Not recorded if you&apos;re under 18, or if your browser sends Do Not
          Track or Global Privacy Control. Included in your data export and deleted with your account.</li>
        <li><strong>Moderation records:</strong> if staff suspend your account or remove something you published, we keep the
          reason, the end date and who did it. Staff may keep a private note on an account. You can ask for these through your
          rights below.</li>
        <li><strong>Consent records:</strong> when you accepted this notice and, for under-18 accounts, the parent&apos;s name,
          relationship, choices and a keyed hash of their IP address, as evidence of consent.</li>
        <li><strong>Your nominee</strong>, if you name one (below).</li>
        <li><strong>Contact form:</strong> your name, email, subject and message, so we can reply.</li>
        <li><strong>Feedback</strong> (the Feedback button, the short survey, &ldquo;Was this helpful?&rdquo; and problem reports): your rating or vote, your message, the page you sent it from and, if you&apos;re signed in, your account. No name or email. Whether you&apos;ve already answered the survey is kept only in your browser.</li>
      </ul>

      <h2>Who processes it for us</h2>
      <p>
        We use these service providers (Data Processors), only to run {SITE_NAME}: <strong>Vercel</strong> (website hosting),
        <strong> Render</strong> (the simulator that runs your code, and while you pair on a project, keeps the two editors in
        step: the code is held only in memory and is gone when you both leave), <strong>Neon</strong> (the database),
        <strong> Google Cloud</strong> (the servers that simulate your code and lay out your chips),
        <strong> GitHub</strong> (encrypted backups), <strong>Brevo</strong> (sends the emails you switch on, so it gets your
        address and the email&apos;s text), and, only if you use the AI tutor or Ask BitStorm, the configured AI provider (such as OpenAI, Google, Anthropic or
        Groq). Some of them process data outside India, which the DPDP Act allows except to countries the Government restricts.
      </p>

      <h2>Cookies, analytics and the AI tutor</h2>
      <p>
        One strictly necessary cookie, <code>bitflow_session</code>, keeps you signed in for up to a week. If you open someone&apos;s
        invite link, a <code>bf_ref</code> cookie remembers who invited you for up to 30 days, until you sign up. Local storage keeps
        editor drafts and the last ranking you saw on your own device. We count page views with a daily counter per page that stores no IP address,
        account or identifier, and nothing is counted if your browser sends Do Not Track or Global Privacy Control. If you&apos;re
        signed in, we also keep the pages you visit (see &quot;Pages you visit while signed in&quot; above).
        Google Analytics 4 runs only if you accept it in the cookie banner (anonymised IP, no advertising); &quot;Cookie
        settings&quot; at the bottom of the page changes your choice, and declining is as easy as accepting.
      </p>
      <p>
        When you use the AI tutor or &quot;Explain my failure&quot;, your question, your code and the test results are sent to the
        AI provider to produce an answer. When you use Ask BitStorm, your question is sent with the {SITE_NAME} pages that match it
        and, if they match, summaries of your own saved BitStorm sweeps; we don&apos;t keep the question. Your username is not
        sent. Nothing is sent unless you use these features.
      </p>

      <h2>Children (under 18)</h2>
      <p>
        Under the DPDP Act a parent or legal guardian must consent for anyone under 18. When an under-18 student signs up, they
        get a link to send their parent, who reads this notice and consents on their own device; the parent can come back to the
        same link to change their choices or withdraw consent, which deletes the account. Until a parent consents the student can
        practise, but can&apos;t join a class or use the AI tutor, and no email is sent to the address they gave. For every under-18 account, always: no analytics or tracking of
        any kind, no public profile, no username on public boards, no comments and no verified assessments; the AI tutor and Ask
        BitStorm only if the parent allows it.
        The parent&apos;s identity is declared, not verified with documents; if you believe a child is using {SITE_NAME} without a
        parent&apos;s consent, tell us through the grievance form and we will act on it.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account and work: until you delete your account (or a parent withdraws consent). Deletion is immediate and removes
          everything linked to the account.</li>
        <li>Logs: error logs and an audit trail of privacy-related actions (consents, exports, deletions, admin changes) are kept for
          one year, as the DPDP Rules require, then deleted. After an account is deleted, the audit trail keeps only that it happened.</li>
        <li>Pages you visit while signed in: 90 days.</li>
        <li>Rate-limit counters: deleted within an hour after they expire.</li>
        <li>Contact messages and feedback: deleted one year after we resolve them.</li>
        <li>Encrypted database backups: 14 days.</li>
      </ul>

      <h2>Your rights</h2>
      <ul>
        <li><strong>Access:</strong> download everything we keep about you, including a summary of how it is processed, from
          your profile (&quot;Your data&quot; → Download my data).</li>
        <li><strong>Correction and erasure:</strong> fix or remove things yourself where the profile allows, delete your account
          from your profile, or ask us through the grievance form (for example to correct your month or year of birth).</li>
        <li><strong>Withdraw consent:</strong> delete your account at any time; it is as easy as giving consent.</li>
        <li><strong>Nominate someone</strong> to exercise these rights if you die or can&apos;t act yourself: profile → &quot;Your data&quot; → Nominee.</li>
        <li><strong>Grievances:</strong> write to the {SITE_NAME} Grievance Officer through the{" "}
          <Link href="/contact?kind=grievance">grievance form</Link> (choose &quot;My personal data&quot;). We answer within {GRIEVANCE_DAYS} days.</li>
        <li><strong>Complain to the Data Protection Board of India</strong> if you are not satisfied with our answer.</li>
      </ul>

      <h2>Security and breaches</h2>
      <p>
        Traffic is encrypted with HTTPS, passwords are hashed with scrypt, the database can only be opened with credentials that
        only our servers hold, and backups are encrypted. If a personal-data breach happens, we will tell the Data Protection Board and everyone affected
        without delay, and within 72 hours, with a notice on the site (not every account has a confirmed email address) explaining what happened, what
        data was involved, what we are doing and what you can do.
      </p>

      <h2>Changes</h2>
      <p>
        If this notice changes in a way that matters, we update the version above and ask you to read and accept it again the next
        time you visit.
      </p>
    </>
  );
}
