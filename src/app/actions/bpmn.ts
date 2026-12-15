"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getProjectAccess } from "@/lib/permissions";
import { getLatestVersion } from "@/lib/documents";
import { AiError, assertAiAvailable } from "@/lib/ai";
import { BPMN_ACTIVE, runBpmnJob } from "@/lib/bpmn-job";
import { versionLabel } from "@/lib/utils";
import type { ActionResult } from "./types";

/**
 * Pede à IA o desenho BPMN da versão atual do documento.
 * Responde na hora; a geração continua em segundo plano (a pessoa pode sair da tela)
 * e avisa no sino quando terminar.
 */
export async function startBpmnGeneration(documentId: string): Promise<ActionResult<{ diagramId: string }>> {
  const user = await requireUser();
  const doc = await db.document.findFirst({ where: { id: String(documentId), deletedAt: null, project: { organizationId: user.organizationId } } });
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) return { ok: false, error: "Só editores e responsáveis do projeto geram o desenho BPMN." };

  const running = await db.bpmnDiagram.findFirst({ where: { documentId: doc.id, status: { in: BPMN_ACTIVE } }, select: { id: true } });
  if (running) return { ok: true, data: { diagramId: running.id }, message: "O desenho deste documento já está sendo gerado." };

  const version = await getLatestVersion(doc.id);
  if (!version) return { ok: false, error: "O documento não tem versão publicada." };
  try {
    await assertAiAvailable(user);
  } catch (e) {
    return { ok: false, error: e instanceof AiError ? e.message : "A IA não está disponível agora." };
  }

  const job = await db.bpmnDiagram.create({
    data: { documentId: doc.id, versionId: version.id, createdById: user.id, stepLabel: "Na fila" },
  });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "BPMN_REQUESTED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    details: { diagramId: job.id, version: versionLabel(version) },
  });
  after(() => runBpmnJob(job.id));
  revalidatePath(`/documents/${doc.id}`, "layout");
  return { ok: true, data: { diagramId: job.id }, message: "Gerando o desenho. Pode continuar trabalhando: avisamos quando ficar pronto." };
}

/** Interrompe uma geração em andamento (quem pediu ou o responsável pelo projeto). */
export async function cancelBpmnGeneration(diagramId: string): Promise<ActionResult> {
  const user = await requireUser();
  const job = await db.bpmnDiagram.findUnique({ where: { id: String(diagramId) }, include: { document: { select: { projectId: true } } } });
  if (!job) return { ok: false, error: "Geração não encontrada." };
  const access = await getProjectAccess(user, job.document.projectId);
  if (job.createdById !== user.id && !access.canManage) return { ok: false, error: "Só quem pediu ou o responsável pelo projeto pode cancelar." };
  const res = await db.bpmnDiagram.updateMany({
    where: { id: job.id, status: { in: BPMN_ACTIVE } },
    data: { status: "CANCELADO", stepLabel: "Cancelado", finishedAt: new Date() },
  });
  if (!res.count) return { ok: false, error: "Esta geração já terminou." };
  revalidatePath(`/documents/${job.documentId}`, "layout");
  return { ok: true, message: "Geração cancelada." };
}
