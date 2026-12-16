import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { versionFileResponse } from "@/lib/downloads";
import { getLatestVersion } from "@/lib/documents";
import { visibleProjects } from "@/lib/permissions";

/**
 * Link fixo do arquivo: sempre entrega a versão MAIS RECENTE do documento (o endereço nunca muda).
 * ?inline=1 abre no navegador (PDF, imagens).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/documents/[documentId]/file">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { documentId } = await ctx.params;
  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: visibleProjects(user) }, select: { id: true } });
  if (!doc) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  const latest = await getLatestVersion(documentId);
  if (!latest?.storageKey) return NextResponse.json({ error: "Este documento não é um arquivo enviado. Use /export?format=pdf." }, { status: 404 });
  return versionFileResponse(latest, new URL(request.url).searchParams.get("inline") === "1", "private, no-cache");
}
