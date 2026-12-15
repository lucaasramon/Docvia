"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { featureBlock } from "@/lib/plan";
import { audit } from "@/lib/audit";
import { getProjectAccess } from "@/lib/permissions";
import { getActiveShareLinks, newShareToken, SHARE_EXPIRY_OPTIONS, type ShareLinkItem } from "@/lib/share";
import { versionLabel } from "@/lib/utils";
import type { ActionResult } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Cria um link público (somente leitura, sem login) para o documento.
 * Só quem pode alterar o projeto (editores/responsáveis) cria links: eles levam o conteúdo para fora do sistema.
 */
export async function createShareLink(input: {
  documentId: string;
  expiresInDays: number | null;
  pinVersionId?: string | null;
  allowDownload: boolean;
  allowQuestions?: boolean;
}): Promise<ActionResult<ShareLinkItem>> {
  const user = await requireUser();
  const parsed = z
    .object({
      documentId: z.string().min(1),
      expiresInDays: z.union([z.literal(7), z.literal(30), z.literal(90), z.null()]),
      pinVersionId: z.string().min(1).nullish(),
      allowDownload: z.boolean(),
      allowQuestions: z.boolean().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Dados inválidos para o link." };
  const { documentId, expiresInDays, pinVersionId, allowDownload, allowQuestions = true } = parsed.data;
  if (!SHARE_EXPIRY_OPTIONS.includes(expiresInDays)) return { ok: false, error: "Prazo inválido." };

  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: { organizationId: user.organizationId } } });
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const blockedByPlan = await featureBlock(user.organizationId, "publicLinks");
  if (blockedByPlan) return { ok: false, error: blockedByPlan };
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit && !access.canManage) {
    return { ok: false, error: "Só editores e responsáveis do projeto podem criar links públicos." };
  }
  let pinned: { id: string; major: number; minor: number } | null = null;
  if (pinVersionId) {
    pinned = await db.documentVersion.findFirst({ where: { id: pinVersionId, documentId }, select: { id: true, major: true, minor: true } });
    if (!pinned) return { ok: false, error: "Versão não encontrada." };
  }

  const link = await db.shareLink.create({
    data: {
      token: newShareToken(),
      documentId,
      versionId: pinned?.id ?? null,
      allowDownload,
      allowQuestions,
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * DAY_MS) : null,
      createdById: user.id,
    },
  });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "SHARE_LINK_CREATED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    details: {
      title: doc.title,
      expiresAt: link.expiresAt?.toISOString() ?? null,
      version: pinned ? versionLabel(pinned) : "sempre a mais recente",
      allowDownload,
      allowQuestions,
    },
  });
  revalidatePath(`/documents/${documentId}`);
  const created = (await getActiveShareLinks(documentId)).find((l) => l.id === link.id)!;
  return { ok: true, data: created };
}

/** Desativa um link: quem o criou ou o responsável pelo projeto. */
export async function revokeShareLink(linkId: string): Promise<ActionResult> {
  const user = await requireUser();
  const link = await db.shareLink.findUnique({ where: { id: linkId }, include: { document: true } });
  if (!link || link.revokedAt) return { ok: false, error: "Link não encontrado." };
  const access = await getProjectAccess(user, link.document.projectId);
  if (link.createdById !== user.id && !access.canManage) {
    return { ok: false, error: "Só quem criou o link ou o responsável pelo projeto pode desativá-lo." };
  }
  await db.shareLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
  await audit({
    userId: user.id,
    projectId: link.document.projectId,
    action: "SHARE_LINK_REVOKED",
    entityType: "DOCUMENT",
    entityId: link.documentId,
    details: { title: link.document.title },
  });
  revalidatePath(`/documents/${link.documentId}`);
  return { ok: true };
}
