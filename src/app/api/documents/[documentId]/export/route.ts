import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { parseExportFormat, versionExportResponse } from "@/lib/downloads";
import { visibleProjects } from "@/lib/permissions";

/**
 * Exporta uma versão de documento editável em PDF ou Word (.docx).
 * Query: ?format=pdf|docx (padrão: docx) & version=<versionId> (padrão: versão atual)
 */
export async function GET(request: Request, ctx: RouteContext<"/api/documents/[documentId]/export">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { documentId } = await ctx.params;
  const params = new URL(request.url).searchParams;
  const versionId = params.get("version");
  const format = parseExportFormat(params.get("format"));
  if (!format) return NextResponse.json({ error: "Formato inválido. Use pdf ou docx." }, { status: 400 });

  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: visibleProjects(user) }, include: { project: true } });
  if (!doc) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  const version = await db.documentVersion.findFirst({
    where: { documentId, ...(versionId ? { id: versionId } : {}) },
    orderBy: [{ major: "desc" }, { minor: "desc" }],
    include: { createdBy: { select: { name: true } } },
  });
  if (!version?.contentHtml) return NextResponse.json({ error: "Versão sem conteúdo." }, { status: 404 });
  return versionExportResponse({ code: doc.code, title: doc.title, projectName: doc.project.name }, { ...version, createdBy: version.createdBy.name }, format);
}
