/** lib/admin-page.ts — the server gate for one staff console page: the section must be one this role may open. */
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-utils";
import { can } from "@/lib/admin-rules";
import { ADMIN_SECTIONS, type AdminSectionId } from "@/lib/admin-sections";

export async function requireSection(id: AdminSectionId) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  const s = ADMIN_SECTIONS.find((x) => x.id === id);
  if (!s) notFound();
  if (!can(user.role, s.perm)) redirect("/admin");
  return user;
}
