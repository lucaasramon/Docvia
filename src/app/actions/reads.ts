"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { markDocumentRead } from "@/lib/reads";
import { visibleProjects } from "@/lib/permissions";

/** Registra que a pessoa abriu esta versão do documento (chamado pelo navegador, não em pré-carregamentos). */
export async function markAsRead(documentId: string, versionId: string) {
  const user = await requireUser();
  const version = await db.documentVersion.findFirst({ where: { id: versionId, documentId, document: { deletedAt: null, project: visibleProjects(user) } }, select: { id: true } });
  if (version) await markDocumentRead(user.id, documentId, version.id);
}
