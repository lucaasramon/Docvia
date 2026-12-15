"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getProjectAccess } from "@/lib/permissions";
import { bumpVersion, getLatestVersion } from "@/lib/documents";
import { notify } from "@/lib/notifications";
import { markDocumentRead } from "@/lib/reads";
import { versionLabel } from "@/lib/utils";
import type { ActionResult } from "./types";

async function loadPending(requestId: string) {
  const request = await db.changeRequest.findUnique({
    where: { id: requestId },
    include: { document: true, createdBy: { select: { id: true, name: true } } },
  });
  if (!request || request.document.deletedAt) throw new Error("Proposta não encontrada.");
  if (request.status !== "PENDENTE") throw new Error("Esta proposta já foi analisada.");
  return request;
}

function revalidate(projectId: string, documentId: string) {
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath(`/documents/${documentId}`, "layout");
  revalidatePath("/");
}

/** O responsável aprova: a proposta vira a nova versão do documento (autoria de quem editou). */
export async function approveChange(requestId: string, note?: string): Promise<ActionResult<{ label: string }>> {
  const user = await requireUser();
  try {
    const request = await loadPending(requestId);
    const doc = request.document;
    const access = await getProjectAccess(user, doc.projectId);
    if (!access.canManage) return { ok: false, error: "Apenas o responsável pelo projeto aprova alterações." };
    if (doc.status === "OBSOLETO" || !access.canEdit) {
      return { ok: false, error: "O projeto está arquivado ou o documento está obsoleto; não é possível aprovar." };
    }

    const latest = await getLatestVersion(doc.id);
    if (latest && latest.id !== request.baseVersionId) {
      return {
        ok: false,
        error: `O documento já mudou depois desta proposta (agora está na ${versionLabel(latest)}). Aprovar apagaria as mudanças mais novas. Recuse e peça para ${request.createdBy.name} refazer a partir da versão atual.`,
      };
    }

    const next = bumpVersion(latest, request.bump === "major" ? "major" : "minor");
    const cleanNote = note?.trim().slice(0, 1000) || null;
    const version = await db.$transaction(async (tx) => {
      const v = await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          ...next,
          changeSummary: request.changeSummary,
          contentHtml: request.contentHtml,
          contentText: request.contentText,
          fileName: request.fileName,
          mimeType: request.mimeType,
          fileSize: request.fileSize,
          storageKey: request.storageKey,
          checksum: request.checksum,
          createdById: request.createdById,
        },
      });
      await tx.changeRequest.update({
        where: { id: request.id },
        data: { status: "APROVADA", reviewedById: user.id, reviewedAt: new Date(), reviewNote: cleanNote, versionId: v.id },
      });
      await tx.document.update({ where: { id: doc.id }, data: { updatedAt: new Date() } });
      return v;
    });

    const label = versionLabel(version);
    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: "CHANGE_APPROVED",
      entityType: "VERSION",
      entityId: version.id,
      details: { title: doc.title, version: label, author: request.createdBy.name, changeSummary: request.changeSummary },
    });
    await notify([request.createdById], user.id, {
      type: "CHANGE_APPROVED",
      title: `${user.name} aprovou sua alteração em ${doc.code} — ${doc.title} (agora na ${label})`,
      body: cleanNote ?? request.changeSummary,
      link: `/documents/${doc.id}`,
    });
    await markDocumentRead(user.id, doc.id, version.id);
    revalidate(doc.projectId, doc.id);
    return { ok: true, message: `Alteração aprovada. O documento agora está na ${label}.`, data: { label } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const rejectSchema = z.string().trim().min(3, "Explique em poucas palavras o motivo, para a pessoa poder corrigir.").max(1000);

/** O responsável recusa, com um motivo que vai para quem editou. */
export async function rejectChange(requestId: string, reason: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = rejectSchema.safeParse(reason);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const request = await loadPending(requestId);
    const doc = request.document;
    const access = await getProjectAccess(user, doc.projectId);
    if (!access.canManage) return { ok: false, error: "Apenas o responsável pelo projeto recusa alterações." };
    await db.changeRequest.update({
      where: { id: request.id },
      data: { status: "RECUSADA", reviewedById: user.id, reviewedAt: new Date(), reviewNote: parsed.data },
    });
    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: "CHANGE_REJECTED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      details: { title: doc.title, author: request.createdBy.name, reason: parsed.data },
    });
    await notify([request.createdById], user.id, {
      type: "CHANGE_REJECTED",
      title: `${user.name} recusou sua alteração em ${doc.code} — ${doc.title}`,
      body: parsed.data,
      link: `/documents/${doc.id}/changes/${request.id}`,
    });
    revalidate(doc.projectId, doc.id);
    return { ok: true, message: "Alteração recusada. A pessoa foi avisada com o motivo." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Quem enviou desiste da própria proposta. */
export async function cancelChange(requestId: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    const request = await loadPending(requestId);
    if (request.createdById !== user.id) return { ok: false, error: "Só quem enviou pode cancelar a proposta." };
    await db.changeRequest.update({ where: { id: request.id }, data: { status: "CANCELADA", reviewedAt: new Date() } });
    await audit({
      userId: user.id,
      projectId: request.document.projectId,
      action: "CHANGE_CANCELLED",
      entityType: "DOCUMENT",
      entityId: request.documentId,
      details: { title: request.document.title },
    });
    revalidate(request.document.projectId, request.documentId);
    return { ok: true, message: "Proposta cancelada." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
