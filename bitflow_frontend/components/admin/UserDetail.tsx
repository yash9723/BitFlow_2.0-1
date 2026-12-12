"use client";
/**
 * components/admin/UserDetail.tsx — one account for staff (GET/PATCH /api/admin/users/[id]): who they are, what they
 * did (their activity timeline, page visits included), what they published, reports by and about them, staff
 * actions on them, a private staff note, and the actions this role may take. Every action asks first and is audited.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import UserFace from "@/components/UserFace";
import { can } from "@/lib/admin-rules";
import ActivityFeed from "./ActivityFeed";
import { Chip, ConfirmAction, Failed, Loading, Segmented, ago, btnDanger, btnPrimary, btnQuiet, field, getJson, sendJson, when } from "./ui";

interface Report { id: string; kind: string; ref: string; reason: string | null; createdAt: string; dismissedAt: string | null; user?: { id: string; username: string } | null }
interface Detail {
  user: {
    id: string; username: string; role: string; createdAt: string; publicProfile: boolean; avatar: string | null; photoAt: string | null; bio: string | null;
    bannedAt: string | null; bannedUntil: string | null; banReason: string | null; bannedBy: string | null; adminNote: string | null;
    minor: boolean; email: string | null; emailVerifiedAt: string | null; totalXp: number; dailyStreak: number; solved: number; openSessions: number;
    counts: { submissions: number; certificates: number; followers: number; following: number; visits: number }; lastActive: string | null;
  };
  repos: { id: string; title: string; slug: string | null; public: boolean; stars: number; removedAt: string | null; removedReason: string | null; updatedAt: string }[];
  ips: { id: string; name: string; stars: number; removedAt: string | null; removedReason: string | null; updatedAt: string }[];
  certificates: { id: string; track: string; issuedAt: string; revokedAt: string | null; revokedReason: string | null }[];
  comments: { id: string; body: string; hidden: boolean; reports: number; createdAt: string; question: { slug: string; title: string } }[];
  reportsBy: Report[];
  reportsAgainst: Report[];
  audit: { id: string; action: string; detail: string | null; createdAt: string; actor: string | null }[];
}

type Tab = "timeline" | "content" | "reports" | "audit";
type Pending =
  | { kind: "message" } | { kind: "ban" } | { kind: "unban" } | { kind: "xp" } | { kind: "role"; role: string }
  | { kind: "reset-profile" } | { kind: "remove-photo" } | { kind: "delete" }
  | { kind: "content"; what: "repo" | "ip" | "cert"; id: string; title: string; restore: boolean };
interface Dialog { title: string; confirm: string; body?: React.ReactNode; danger?: boolean; reason?: { label: string; placeholder?: string }; fields?: React.ReactNode; run: (reason: string) => Promise<string | null> }

const ROLE_NAME: Record<string, string> = { STUDENT: "Student", MODERATOR: "Moderator", ADMIN: "Admin" };
const listHead = "px-4 py-2 font-term text-[10px] uppercase tracking-[0.16em] text-dim";
const list = "rounded-xl border border-rim bg-pit/40 divide-y divide-rim/60";

export default function UserDetail({ id, role, meId }: { id: string; role: string; meId: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("timeline");
  const [pending, setPending] = useState<Pending | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  // Fields the dialogs share.
  const [text, setText] = useState("");
  const [href, setHref] = useState("");
  const [days, setDays] = useState("7");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [noteState, setNoteState] = useState("idle");

  const load = useCallback(() => {
    setError(null);
    getJson<Detail>(`/api/admin/users/${id}`).then((x) => { setD(x); setNote(x.user.adminNote ?? ""); }, (e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  if (deleted) return <p className="text-[13px] text-ghost">Account deleted. <Link href="/admin/users" className="text-info underline">Back to users</Link></p>;
  if (error) return <Failed message={error} retry={load} />;
  if (!d) return <Loading what="this account" />;

  const u = d.user;
  const self = u.id === meId;
  const onStaff = u.role !== "STUDENT";
  const mayTouch = !self && (role === "ADMIN" || !onStaff);   // only an admin acts on staff
  const act = async (body: Record<string, unknown>, ok: string) => {
    const r = await sendJson(`/api/admin/users/${u.id}`, body);
    if (!r.ok) return r.error ?? "That didn't work.";
    if (r.data?.deleted) { setDeleted(true); return null; }
    setDone(ok); load();
    return null;
  };
  const open = (p: Pending) => { setText(""); setHref(""); setAmount(""); setDays("7"); setDone(null); setPending(p); };

  const dialogFor = (p: Pending): Dialog => {
    switch (p.kind) {
      case "message": return {
        title: `Message @${u.username}`, confirm: "Send", body: "They see it in their notifications as “From BitFlow staff”. Your name isn't shown.",
        fields: (
          <div className="space-y-3">
            <label className="block space-y-1.5"><span className="text-[12px] text-pale">Message</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={500} className={`${field} resize-y`} placeholder="What do you want to tell them?" /></label>
            <label className="block space-y-1.5"><span className="text-[12px] text-pale">Link (optional, a page on BitFlow)</span>
              <input value={href} onChange={(e) => setHref(e.target.value)} className={field} placeholder="/problems/fifo" /></label>
          </div>
        ),
        run: () => act({ action: "message", text, href: href.trim() || undefined }, "Message sent."),
      };
      case "ban": return {
        title: `Suspend @${u.username}?`, confirm: "Suspend", danger: true,
        reason: { label: "Reason (they see it when they try to sign in)", placeholder: "e.g. Posting other people's solutions" },
        body: "They're signed out everywhere, can't sign in, and their stars stop counting until the suspension ends.",
        fields: (
          <label className="block space-y-1.5"><span className="text-[12px] text-pale">How long</span>
            <select value={days} onChange={(e) => setDays(e.target.value)} className={field}>
              <option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="">Until unbanned</option>
            </select></label>
        ),
        run: (reason) => act({ action: "ban", reason, days: days ? Number(days) : null }, "Suspended."),
      };
      case "unban": return { title: `Lift @${u.username}'s suspension?`, confirm: "Lift suspension", body: "They can sign in again straight away.", run: () => act({ action: "unban" }, "Suspension lifted.") };
      case "xp": return {
        title: `Adjust @${u.username}'s XP`, confirm: "Adjust",
        reason: { label: "Reason (kept in the audit trail)", placeholder: "e.g. Refund for the broken contest" },
        body: `They have ${u.totalXp.toLocaleString()} XP. A negative number takes XP away; the total never goes below zero.`,
        fields: (
          <label className="block space-y-1.5"><span className="text-[12px] text-pale">Amount</span>
            <input type="number" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} placeholder="50 or -50" /></label>
        ),
        run: (reason) => act({ action: "xp", amount: Number(amount), reason }, "XP adjusted."),
      };
      case "role": return {
        title: `Make @${u.username} ${p.role === "STUDENT" ? "a student" : p.role === "ADMIN" ? "an admin" : "a moderator"}?`, confirm: "Change role",
        danger: p.role === "ADMIN",
        body: p.role === "ADMIN" ? "Admins can do everything here, including suspending and deleting accounts and changing roles."
          : p.role === "MODERATOR" ? "Moderators handle reports, comments and takedowns, read activity and message people. They can't suspend, delete or change roles."
          : "They lose access to the staff console.",
        run: () => act({ action: "role", role: p.role }, "Role changed."),
      };
      case "reset-profile": return { title: "Reset their profile?", confirm: "Reset", danger: true, body: "Clears their bio, links, avatar and look. Their work stays.", run: () => act({ action: "reset-profile" }, "Profile reset.") };
      case "remove-photo": return { title: "Remove their photo?", confirm: "Remove photo", danger: true, body: "The photo is deleted; they can upload another.", run: () => act({ action: "remove-photo" }, "Photo removed.") };
      case "delete": return {
        title: `Delete @${u.username}?`, confirm: "Delete for good", danger: true,
        body: <>Their account and everything in it is deleted. <strong className="text-danger">This can&apos;t be undone.</strong></>,
        run: () => act({ action: "delete" }, "Deleted."),
      };
      case "content": {
        const verb = p.restore ? "Restore" : p.what === "cert" ? "Revoke" : "Take down";
        return {
          title: `${verb} ${p.title}?`, confirm: verb, danger: !p.restore,
          reason: { label: "Reason (shown to the owner, kept in the audit trail)" },
          body: p.restore ? "It becomes visible again." : p.what === "cert" ? "The certificate page will say it was revoked." : "Everyone but the owner and staff will get “not found”.",
          run: async (reason) => {
            const action = p.restore ? "restore" : p.what === "cert" ? "revoke" : "hide";
            const r = await sendJson("/api/admin/content", { kind: p.what, id: p.id, action, reason });
            if (!r.ok) return r.error ?? "That didn't work.";
            setDone(`${verb}: ${p.title}`); load();
            return null;
          },
        };
      }
    }
  };
  const dialog = pending ? dialogFor(pending) : null;

  const saveNote = async () => {
    setNoteState("saving");
    const r = await sendJson(`/api/admin/users/${u.id}`, { action: "note", note });
    setNoteState(r.ok ? "saved" : r.error ?? "Couldn't save.");
  };

  const contentRow = (k: "repo" | "ip" | "cert", rowId: string, title: string, link: string, removedAt: string | null, removedReason: string | null, meta: string) => {
    const mayAct = k === "cert" ? can(role, "certificates") : can(role, "content.hide");
    return (
      <li key={`${k}-${rowId}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <Link href={link} className="font-mono text-[12.5px] text-bright hover:underline truncate">{title}</Link>
            {removedAt && <Chip tone="danger">{k === "cert" ? "revoked" : "taken down"}</Chip>}
          </div>
          <div className="text-[11.5px] text-dim truncate">{meta}{removedReason && <> · <span className="text-danger/90">{removedReason}</span></>}</div>
        </div>
        {mayAct && (removedAt
          ? <button type="button" className={btnQuiet} onClick={() => open({ kind: "content", what: k, id: rowId, title, restore: true })}>Restore</button>
          : <button type="button" className={btnDanger} onClick={() => open({ kind: "content", what: k, id: rowId, title, restore: false })}>{k === "cert" ? "Revoke" : "Take down"}</button>)}
      </li>
    );
  };
  const empty = (what: string) => <li className="px-4 py-4 text-[12px] text-dim">{what}</li>;

  const stats: [string, string | number][] = [
    ["XP", u.totalXp.toLocaleString()], ["Streak", `${u.dailyStreak} d`], ["Solved", u.solved], ["Runs + submits", u.counts.submissions],
    ["Certificates", u.counts.certificates], ["Followers", u.counts.followers], ["Page visits", u.counts.visits], ["Signed in on", `${u.openSessions} device${u.openSessions === 1 ? "" : "s"}`],
  ];
  const reportLists: [string, Report[]][] = [["About them or their work", d.reportsAgainst], ["Filed by them", d.reportsBy]];

  return (
    <div className="space-y-6">
      <div className="text-[12px]"><Link href="/admin/users" className="text-ghost hover:text-bright">← Users</Link></div>

      <header className="flex flex-wrap items-start gap-5 border-b border-rim pb-6">
        <UserFace photo={u.photoAt ? `/api/u/${encodeURIComponent(u.username)}/photo?v=${new Date(u.photoAt).getTime().toString(36)}` : null}
                  avatar={u.avatar} seed={u.username} size={72} />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-[24px] leading-none text-bright">@{u.username}</h1>
            {onStaff && <Chip tone={u.role === "ADMIN" ? "info" : "warn"}>{ROLE_NAME[u.role] ?? u.role}</Chip>}
            {u.minor && <Chip tone="warn">under 18</Chip>}
            {u.bannedAt && <Chip tone="danger">suspended</Chip>}
            {!u.publicProfile && <Chip>private profile</Chip>}
            {self && <Chip tone="phosphor">you</Chip>}
          </div>
          <p className="text-[12.5px] text-ghost">
            Joined {when(u.createdAt)} · last active {ago(u.lastActive)} · email {u.email ? <>{u.email}{u.emailVerifiedAt ? " (verified)" : " (unverified)"}</> : "none"}
          </p>
          {u.bio && <p className="text-[12.5px] text-pale max-w-2xl">{u.bio}</p>}
          <Link href={`/u/${encodeURIComponent(u.username)}`} className="inline-block text-[12px] text-info hover:underline">Public profile ↗</Link>
        </div>
      </header>

      {u.bannedAt && (
        <p role="status" className="rounded-lg border border-danger/40 bg-danger/5 px-4 py-3 text-[12.5px] text-danger">
          Suspended {u.bannedUntil ? `until ${when(u.bannedUntil)}` : "until unbanned"}{u.bannedBy ? ` by @${u.bannedBy}` : ""}, {ago(u.bannedAt)}{u.banReason ? `: ${u.banReason}` : "."}
        </p>
      )}
      {done && <p role="status" className="text-[12.5px] text-phosphor">{done}</p>}

      <dl className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 divide-x divide-y xl:divide-y-0 divide-rim/70 rounded-xl border border-rim bg-pit/40 overflow-hidden">
        {stats.map(([k, v]) => (
          <div key={k} className="px-4 py-3 min-w-0">
            <dt className="font-term text-[10px] uppercase tracking-[0.16em] text-dim truncate">{k}</dt>
            <dd className="mt-1 font-mono text-[18px] tabular-nums text-bright truncate">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        <section className="min-w-0 space-y-4">
          <Segmented label="Show" value={tab} onChange={setTab}
                     options={[["timeline", "Timeline"], ["content", `Content (${d.repos.length + d.ips.length + d.certificates.length})`], ["reports", `Reports (${d.reportsAgainst.length})`], ["audit", `Staff actions (${d.audit.length})`]] as const} />

          {tab === "timeline" && (can(role, "activity.read") ? <ActivityFeed userId={u.id} compact /> : <p className="text-[12px] text-dim">Your role can&apos;t read activity.</p>)}

          {tab === "content" && (
            <div className="space-y-4">
              <ul aria-label="Repos" className={list}>
                <li className={listHead}>Repos</li>
                {d.repos.length === 0 && empty("No repos.")}
                {d.repos.map((r) => contentRow("repo", r.id, r.title, r.slug ? `/u/${encodeURIComponent(u.username)}/${r.slug}` : `/s/${r.id}`, r.removedAt, r.removedReason,
                  `${r.public ? "public" : "private"} · ★ ${r.stars} · ${ago(r.updatedAt)}`))}
              </ul>
              <ul aria-label="IP blocks" className={list}>
                <li className={listHead}>IP blocks</li>
                {d.ips.length === 0 && empty("No IP blocks.")}
                {d.ips.map((p) => contentRow("ip", p.id, p.name, `/ip/${encodeURIComponent(p.name)}`, p.removedAt, p.removedReason, `★ ${p.stars} · ${ago(p.updatedAt)}`))}
              </ul>
              <ul aria-label="Certificates" className={list}>
                <li className={listHead}>Certificates</li>
                {d.certificates.length === 0 && empty("No certificates.")}
                {d.certificates.map((c) => contentRow("cert", c.id, c.track, `/c/${c.id}`, c.revokedAt, c.revokedReason, `issued ${when(c.issuedAt)}`))}
              </ul>
              <ul aria-label="Recent problem comments" className={list}>
                <li className={listHead}>Recent problem comments</li>
                {d.comments.length === 0 && empty("No comments.")}
                {d.comments.map((c) => (
                  <li key={c.id} className="px-4 py-2.5 text-[12.5px]">
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-dim">
                      <Link href={`/problems/${c.question.slug}`} className="text-ghost hover:underline">{c.question.title}</Link> · {ago(c.createdAt)}
                      {c.hidden && <Chip tone="danger">hidden</Chip>}{c.reports > 0 && <Chip tone="warn">{c.reports} reports</Chip>}
                    </div>
                    <p className="text-pale line-clamp-2">{c.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "reports" && (
            <div className="grid lg:grid-cols-2 gap-4">
              {reportLists.map(([label, rows]) => (
                <ul key={label} aria-label={label} className={list}>
                  <li className={listHead}>{label}</li>
                  {rows.length === 0 && empty("None.")}
                  {rows.map((r) => (
                    <li key={r.id} className="px-4 py-2.5 text-[12.5px]">
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-dim">
                        <Chip>{r.kind}</Chip> {ago(r.createdAt)}
                        {r.user && <>by <Link href={`/admin/users/${r.user.id}`} className="font-mono text-info hover:underline">@{r.user.username}</Link></>}
                        {r.dismissedAt && <Chip tone="phosphor">dismissed</Chip>}
                      </div>
                      <p className="text-pale">{r.reason || <span className="text-dim">No reason given.</span>}</p>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          )}

          {tab === "audit" && (
            <ol aria-label="Staff actions" className={list}>
              {d.audit.length === 0 && empty("No staff actions on this account.")}
              {d.audit.map((a) => (
                <li key={a.id} className="grid grid-cols-[100px_minmax(0,1fr)] gap-3 px-4 py-2.5 text-[12.5px]">
                  <time dateTime={a.createdAt} title={when(a.createdAt)} className="text-dim tabular-nums">{ago(a.createdAt)}</time>
                  <div className="min-w-0">
                    <span className="font-mono text-pale">{a.action}</span> <span className="text-dim">by {a.actor ? `@${a.actor}` : "the system"}</span>
                    {a.detail && <div className="text-[11.5px] text-ghost truncate" title={a.detail}>{a.detail}</div>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <aside className="space-y-4 xl:sticky xl:top-20">
          <section className="rounded-xl border border-rim bg-pit/40 p-4 space-y-3" aria-label="Actions">
            <h2 className="text-[13px] font-semibold text-bright">Actions</h2>
            {self && <p className="text-[12px] text-dim">You can&apos;t act on your own account here.</p>}
            {!self && !mayTouch && <p className="text-[12px] text-dim">Only an admin can act on a staff account.</p>}
            <div className="grid gap-2">
              {!self && can(role, "users.message") && <button type="button" className={btnPrimary} onClick={() => open({ kind: "message" })}>Message</button>}
              {mayTouch && can(role, "users.ban") && (u.bannedAt
                ? <button type="button" className={btnQuiet} onClick={() => open({ kind: "unban" })}>Lift suspension</button>
                : <button type="button" className={btnDanger} onClick={() => open({ kind: "ban" })}>Suspend…</button>)}
              {mayTouch && can(role, "xp") && <button type="button" className={btnQuiet} onClick={() => open({ kind: "xp" })}>Adjust XP…</button>}
              {mayTouch && can(role, "users.profile") && <button type="button" className={btnQuiet} onClick={() => open({ kind: "reset-profile" })}>Reset profile</button>}
              {mayTouch && can(role, "users.profile") && u.photoAt && <button type="button" className={btnQuiet} onClick={() => open({ kind: "remove-photo" })}>Remove photo</button>}
            </div>
            {mayTouch && can(role, "users.role") && (
              <div className="space-y-1.5 border-t border-rim/70 pt-3">
                <div className="text-[11.5px] text-dim">Role</div>
                <div className="flex flex-wrap gap-1.5">
                  {(["STUDENT", "MODERATOR", "ADMIN"] as const).map((r) => (
                    <button key={r} type="button" disabled={u.role === r || (u.minor && r !== "STUDENT")} aria-pressed={u.role === r}
                            onClick={() => open({ kind: "role", role: r })}
                            className={`rounded-md border px-2.5 py-1 text-[12px] ${u.role === r ? "border-info/60 bg-info/10 text-info" : "border-rim text-ghost hover:text-bright disabled:opacity-40"}`}>
                      {ROLE_NAME[r]}
                    </button>
                  ))}
                </div>
                {u.minor && <p className="text-[11px] text-dim">Under-18 accounts can&apos;t be staff.</p>}
              </div>
            )}
            {mayTouch && can(role, "users.delete") && (
              <div className="border-t border-rim/70 pt-3"><button type="button" className={`${btnDanger} w-full`} onClick={() => open({ kind: "delete" })}>Delete account…</button></div>
            )}
          </section>

          {can(role, "users.note") && (
            <section className="rounded-xl border border-rim bg-pit/40 p-4 space-y-2" aria-label="Staff note">
              <h2 className="text-[13px] font-semibold text-bright">Staff note</h2>
              <p className="text-[11.5px] text-dim">Only staff see this. The person can get it through their privacy rights.</p>
              <textarea value={note} onChange={(e) => { setNote(e.target.value); setNoteState("idle"); }} rows={5} maxLength={2000} className={`${field} resize-y`}
                        aria-label="Staff note" placeholder="Context for other staff…" />
              <div className="flex items-center gap-3">
                <button type="button" onClick={saveNote} disabled={noteState === "saving" || note === (u.adminNote ?? "")} className={btnQuiet}>Save note</button>
                <span role="status" className={`text-[11.5px] ${noteState === "saved" ? "text-phosphor" : noteState === "idle" || noteState === "saving" ? "text-dim" : "text-danger"}`}>
                  {noteState === "saved" ? "Saved." : noteState === "saving" ? "Saving…" : noteState === "idle" ? "" : noteState}
                </span>
              </div>
            </section>
          )}
        </aside>
      </div>

      <ConfirmAction open={!!dialog} title={dialog?.title ?? ""} body={dialog?.body} confirm={dialog?.confirm ?? ""} danger={dialog?.danger}
                     reason={dialog?.reason} onClose={() => setPending(null)} onConfirm={(reason) => dialog!.run(reason)}>
        {dialog?.fields}
      </ConfirmAction>
    </div>
  );
}
