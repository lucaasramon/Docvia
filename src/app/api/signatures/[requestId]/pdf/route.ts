import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { signedPdfResponse } from "@/lib/signature-pdf";

/** PDF com a página de assinaturas, para a equipe (aba Assinaturas do documento). */
export async function GET(_request: Request, ctx: RouteContext<"/api/signatures/[requestId]/pdf">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { requestId } = await ctx.params;
  const request = await db.signatureRequest.findUnique({ where: { id: requestId }, include: { document: true } });
  if (!request || request.document.deletedAt) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  if (!(await getProjectAccess(user, request.document.projectId)).canView) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  return signedPdfResponse(requestId);
}
