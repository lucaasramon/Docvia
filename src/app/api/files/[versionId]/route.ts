import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { versionFileResponse } from "@/lib/downloads";

/** Download/visualização do arquivo de uma versão. ?inline=1 abre no navegador (ex.: PDF). */
export async function GET(request: Request, ctx: RouteContext<"/api/files/[versionId]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { versionId } = await ctx.params;
  const version = await db.documentVersion.findUnique({ where: { id: versionId }, include: { document: true } });
  if (!version?.storageKey || version.document.deletedAt) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }
  if (!(await getProjectAccess(user, version.document.projectId)).canView) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  return versionFileResponse(version, new URL(request.url).searchParams.get("inline") === "1");
}
