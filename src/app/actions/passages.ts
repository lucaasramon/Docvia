"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { MAX_QUOTE_CHARS } from "@/lib/text-anchor";
import { createShareLink } from "./share";
import type { ActionResult } from "./types";

const schema = z.object({
  documentId: z.string().min(1),
  versionId: z.string().min(1),
  quote: z.string().trim().min(2, "Selecione um trecho maior.").max(MAX_QUOTE_CHARS, `Selecione um trecho menor (até ${MAX_QUOTE_CHARS} caracteres).`),
  prefix: z.string().max(200),
  suffix: z.string().max(200),
  /** internal: equipe (pede login) · public: link público existente (shareLinkId) ou um novo (createPublic). */
  target: z.enum(["internal", "public"]),
  shareLinkId: z.string().min(1).optional(),
  createPublic: z.boolean().optional(),
});

/**
 * Cria um link que abre o documento já rolado até o trecho selecionado, com ele destacado.
 * Devolve o caminho (sem o domínio): /documents/<id>?trecho=<x> ou /s/<token>?trecho=<x>.
 */
export async function createPassageLink(input: z.infer<typeof schema>): Promise<ActionResult<{ path: string; createdPublicLink: boolean }>> {
  const user = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { documentId, versionId, quote, prefix, suffix, target, shareLinkId, createPublic } = parsed.data;

  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: { organizationId: user.organizationId } }, select: { id: true, projectId: true } });
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canView) return { ok: false, error: "Você não tem acesso a este documento." };
  if (!(await db.documentVersion.findFirst({ where: { id: versionId, documentId }, select: { id: true } }))) {
    return { ok: false, error: "Versão não encontrada." };
  }

  // Link público: um já ativo deste documento, ou um novo (só quem pode criar links públicos).
  let token: string | null = null;
  let createdPublicLink = false;
  if (target === "public") {
    if (shareLinkId) {
      const link = await db.shareLink.findFirst({
        where: { id: shareLinkId, documentId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        select: { token: true },
      });
      if (!link) return { ok: false, error: "Este link público não está mais ativo." };
      token = link.token;
    } else if (createPublic) {
      const created = await createShareLink({ documentId, expiresInDays: 30, allowDownload: false, allowQuestions: true });
      if (!created.ok) return created;
      token = created.data!.token;
      createdPublicLink = true;
    } else {
      return { ok: false, error: "Escolha um link público." };
    }
  }

  // A mesma pessoa copiando o mesmo trecho de novo reaproveita o código.
  const existing = await db.passageLink.findFirst({
    where: { documentId, versionId, quote, prefix, suffix, createdById: user.id },
    select: { id: true },
  });
  const passage =
    existing ??
    (await db.passageLink.create({
      data: { id: randomBytes(6).toString("base64url"), documentId, versionId, quote, prefix, suffix, createdById: user.id },
      select: { id: true },
    }));

  const path = token ? `/s/${token}?trecho=${passage.id}` : `/documents/${documentId}?trecho=${passage.id}`;
  return { ok: true, data: { path, createdPublicLink } };
}
