/**
 * lib/admin-sections.ts — the staff console's sections (app/admin/[section]), their sidebar groups and the
 * permission each needs (lib/admin-rules.ts). The sidebar, command search and the route gate all read this.
 */
import { can, type Perm } from "./admin-rules";

export const ADMIN_SECTIONS = [
  { id: "overview",      label: "Overview",      group: "People",  perm: "users.read",    hint: "Health of the site at a glance" },
  { id: "activity",      label: "Activity",      group: "People",  perm: "activity.read", hint: "What everyone is doing, live" },
  { id: "users",         label: "Users",         group: "People",  perm: "users.read",    hint: "Find an account, suspend, message" },
  { id: "reports",       label: "Reports",       group: "People",  perm: "reports",       hint: "Reported repos, profiles and comments" },
  { id: "content",       label: "Content",       group: "Content", perm: "content.hide",  hint: "Take down repos and IP, revoke certificates" },
  { id: "problems",      label: "Problems",      group: "Content", perm: "content.edit",  hint: "Registry, references, editorials" },
  { id: "contests",      label: "Contests",      group: "Content", perm: "content.edit",  hint: "Create and edit contests" },
  { id: "announcements", label: "Announcements", group: "Site",    perm: "notice",        hint: "Posts on the bell and /announcements" },
  { id: "messages",      label: "Messages",      group: "Site",    perm: "system",        hint: "Contact form" },
  { id: "feedback",      label: "Feedback",      group: "Site",    perm: "system",        hint: "Survey and helpful votes" },
  { id: "analytics",     label: "Analytics",     group: "Ops",     perm: "export",        hint: "Traffic and data exports" },
  { id: "audit",         label: "Audit trail",   group: "Ops",     perm: "system",        hint: "Every staff action, filterable" },
  { id: "system",        label: "System",        group: "Ops",     perm: "system",        hint: "Database, site notice, errors" },
] as const satisfies readonly { id: string; label: string; group: string; perm: Perm; hint: string }[];

export type AdminSectionId = (typeof ADMIN_SECTIONS)[number]["id"];
export const ADMIN_GROUPS = ["People", "Content", "Site", "Ops"] as const;

export const isAdminSection = (s: string): s is AdminSectionId => ADMIN_SECTIONS.some((x) => x.id === s);
export const sectionsFor = (role: string | null | undefined) => ADMIN_SECTIONS.filter((s) => can(role, s.perm));
export const adminHref = (id: AdminSectionId) => (id === "overview" ? "/admin" : `/admin/${id}`);
