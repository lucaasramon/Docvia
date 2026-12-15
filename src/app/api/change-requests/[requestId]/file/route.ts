import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { versionFileResponse } from "@/lib/downloads";

/** Download/visualização do arquivo de uma proposta de alteração. ?inline=1 abre no navegador. */
export async function GET(request: Request, ctx: RouteContext<"/api/change-requests/[requestId]/file">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { requestId } = await ctx.params;
  const proposal = await db.changeRequest.findUnique({ where: { id: requestId }, include: { document: true } });
  if (!proposal?.storageKey || proposal.document.deletedAt) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }
  if (!(await getProjectAccess(user, proposal.document.projectId)).canView) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  return versionFileResponse(proposal, new URL(request.url).searchParams.get("inline") === "1");
}
