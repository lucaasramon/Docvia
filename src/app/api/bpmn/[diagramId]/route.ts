import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";

/** Andamento de uma geração de BPMN (a tela consulta a cada poucos segundos). */
export async function GET(_req: Request, ctx: RouteContext<"/api/bpmn/[diagramId]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { diagramId } = await ctx.params;
  const job = await db.bpmnDiagram.findUnique({
    where: { id: diagramId },
    select: {
      id: true, status: true, progress: true, stepLabel: true, totalParts: true, doneParts: true, error: true,
      createdAt: true, startedAt: true, documentId: true,
      document: { select: { code: true, title: true, projectId: true, deletedAt: true } },
    },
  });
  if (!job || job.document.deletedAt) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  const access = await getProjectAccess(user, job.document.projectId);
  if (!access.canView) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  return NextResponse.json(
    {
      id: job.id,
      status: job.status,
      progress: job.progress,
      stepLabel: job.stepLabel,
      totalParts: job.totalParts,
      doneParts: job.doneParts,
      error: job.error,
      startedAt: (job.startedAt ?? job.createdAt).toISOString(),
      documentId: job.documentId,
      documentLabel: `${job.document.code} — ${job.document.title}`,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
