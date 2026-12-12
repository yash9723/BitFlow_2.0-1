"use client";
/**
 * components/admin/AdminUsers.tsx — find an account (GET /api/admin/users): search, filter by role, status and recent
 * activity, sort, page. Each row opens the account's staff page (/admin/users/[id]), where the actions are.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import UserFace from "@/components/UserFace";
import { Chip, Failed, Loading, Segmented, ago, btnQuiet, field, getJson } from "./ui";

interface UserRow {
  id: string; username: string; role: string; createdAt: string; publicProfile: boolean; bannedAt: string | null; bannedUntil: string | null;
  avatar?: string | null; minor: boolean; totalXp: number; solved: number; submissions: number; certificates: number; lastActive: string | null;
}
interface Page { users: UserRow[]; matching: number; totalUsers: number; page: number; pageSize: number }

type Role = "" | "STUDENT" | "MODERATOR" | "ADMIN";
type Status = "" | "banned" | "minor";
type Active = "" | "7" | "30";

export default function AdminUsers() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role>("");
  const [status, setStatus] = useState<Status>("");
  const [active, setActive] = useState<Active>("");
  const [sort, setSort] = useState<"new" | "xp">("new");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQuery(q.trim().replace(/^@/, "")); setPage(0); }, 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let on = true;
    setError(null);
    const p = new URLSearchParams({ q: query, sort, page: String(page) });
    if (role) p.set("role", role);
    if (status) p.set("status", status);
    if (active) p.set("active", active);
    getJson<Page>(`/api/admin/users?${p}`).then((d) => on && setData(d), (e) => on && setError(e.message));
    return () => { on = false; };
  }, [query, role, status, active, sort, page]);

  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0); };
  const pages = data ? Math.max(1, Math.ceil(data.matching / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search @username" aria-label="Search users" className={`${field} max-w-xs`} />
        <Segmented label="Role" value={role} onChange={reset(setRole)} options={[["", "Everyone"], ["STUDENT", "Students"], ["MODERATOR", "Moderators"], ["ADMIN", "Admins"]] as const} />
        <Segmented label="Status" value={status} onChange={reset(setStatus)} options={[["", "Any status"], ["banned", "Suspended"], ["minor", "Under 18"]] as const} />
        <Segmented label="Active" value={active} onChange={reset(setActive)} options={[["", "Any time"], ["7", "Active 7 d"], ["30", "Active 30 d"]] as const} />
        <label className="ml-auto flex items-center gap-2 text-[12px] text-ghost">Sort
          <select value={sort} onChange={(e) => reset(setSort)(e.target.value as "new" | "xp")} className={`${field} w-auto py-1.5`}>
            <option value="new">Newest</option><option value="xp">Most XP</option>
          </select>
        </label>
      </div>

      {error && <Failed message={error} />}
      {!data && !error && <Loading what="users" />}
      {data && (
        <>
          <p className="text-[12px] text-dim">{data.matching.toLocaleString()} of {data.totalUsers.toLocaleString()} accounts</p>
          <div className="overflow-x-auto rounded-xl border border-rim bg-pit/40">
            <table className="w-full text-[12.5px]">
              <thead className="text-left font-term text-[10px] uppercase tracking-[0.14em] text-dim">
                <tr className="border-b border-rim/70">
                  <th className="px-4 py-2 font-normal">Account</th><th className="px-2 font-normal text-right">XP</th><th className="px-2 font-normal text-right">Solved</th>
                  <th className="px-2 font-normal text-right">Runs</th><th className="px-2 font-normal text-right">Certs</th>
                  <th className="px-2 font-normal">Joined</th><th className="px-2 font-normal">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rim/50">
                {data.users.map((u) => (
                  <tr key={u.id} className="group hover:bg-void/40">
                    <td className="px-4 py-2">
                      <Link href={`/admin/users/${u.id}`} className="flex items-center gap-2.5 min-w-0">
                        <UserFace avatar={u.avatar ?? null} seed={u.username} size={24} />
                        <span className="font-mono text-bright group-hover:text-info truncate">@{u.username}</span>
                        {u.role === "ADMIN" && <Chip tone="info">admin</Chip>}
                        {u.role === "MODERATOR" && <Chip tone="warn">mod</Chip>}
                        {u.minor && <Chip>u18</Chip>}
                        {u.bannedAt && <Chip tone="danger">{u.bannedUntil ? `suspended ${ago(u.bannedUntil)}` : "suspended"}</Chip>}
                      </Link>
                    </td>
                    <td className="px-2 text-right tabular-nums text-phosphor">{u.totalXp.toLocaleString()}</td>
                    <td className="px-2 text-right tabular-nums text-ghost">{u.solved}</td>
                    <td className="px-2 text-right tabular-nums text-ghost">{u.submissions}</td>
                    <td className="px-2 text-right tabular-nums text-ghost">{u.certificates || ""}</td>
                    <td className="px-2 text-dim whitespace-nowrap">{new Date(u.createdAt).toLocaleDateString()}</td>
                    <td className="px-2 text-dim whitespace-nowrap">{ago(u.lastActive)}</td>
                  </tr>
                ))}
                {data.users.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-ghost">No accounts match.</td></tr>}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-3 text-[12px] text-dim">
              <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className={btnQuiet}>← Previous</button>
              <span className="tabular-nums">Page {page + 1} of {pages}</span>
              <button type="button" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} className={btnQuiet}>Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
