/**
 * POST /api/ip/[name]/import { projectId, version? } — add a block's sources to one of your projects, as extra design
 * files named "<block>__<file>" (lib/ip.ts importNames), and save a project version saying so. The project's own
 * limits apply (lib/projects.ts projectContent). Testbenches stay in the library.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { projectContent } from "@/lib/projects";
import { compareSemver, importNames } from "@/lib/ip";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { name: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to add a block to a project." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const project = await prisma.project.findFirst({ where: { id: String(body?.projectId ?? ""), ownerId: me.id } });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const versions = await prisma.ipVersion.findMany({ where: { package: { name: params.name } }, select: { version: true, yankedAt: true, manifest: true, files: true } });
  const v = typeof body?.version === "string" ? versions.find((x) => x.version === body.version)
    : versions.filter((x) => !x.yankedAt).sort((a, b) => compareSemver(b.version, a.version))[0];
  if (!v) return NextResponse.json({ error: "No such block or version." }, { status: 404 });

  const sources: string[] = JSON.parse(v.manifest).sources;
  const files: Record<string, string> = JSON.parse(v.files);
  const names = importNames(params.name, sources);
  const existing: { name: string; content: string }[] = project.files ? JSON.parse(project.files) : [];
  const kept = existing.filter((f) => !Object.values(names).includes(f.name));   // importing again replaces the old copy
  const checked = projectContent({
    designCode: project.designCode, testbenchCode: project.testbenchCode, designLanguage: project.designLanguage, testbenchLanguage: project.testbenchLanguage,
    pins: project.pins ? JSON.parse(project.pins) : undefined,
    files: [...kept, ...sources.map((s) => ({ name: names[s], content: files[s] }))],
  });
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: checked.status });

  const { content } = checked;
  await prisma.project.update({
    where: { id: project.id },
    data: { ...content, versions: { create: { ...content, message: `Added ${params.name}@${v.version} from the IP library` } } },
  });
  return NextResponse.json({ added: Object.values(names), version: v.version });
}
