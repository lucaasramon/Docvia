"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { featureBlock, hasFeature } from "@/lib/plan";
import { audit } from "@/lib/audit";
import { assertCanEdit, getProjectAccess, visibleProjects } from "@/lib/permissions";
import { sanitizeDocumentHtml, htmlToText } from "@/lib/html";
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUS, LOCK_TIMEOUT_MS } from "@/lib/constants";
import { templateHtml } from "@/lib/template-library";
import { bumpVersion, getLatestVersion, normalizeTags, withUniqueCode } from "@/lib/documents";
import { versionLabel } from "@/lib/utils";
import { notifyComment, notifyStatusChange } from "@/lib/notifications";
import { markDocumentRead } from "@/lib/reads";
import { submitChangeRequest } from "@/lib/change-requests";
import type { ActionResult } from "./types";

const categoryKeys = Object.keys(DOCUMENT_CATEGORIES) as [string, ...string[]];
const statusKeys = Object.keys(DOCUMENT_STATUS) as [string, ...string[]];

async function loadDocument(documentId: string, user: CurrentUser) {
  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: visibleProjects(user) } });
  if (!doc) throw new Error("Documento não encontrado.");
  return doc;
}

function revalidateDoc(projectId: string, documentId: string) {
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath(`/documents/${documentId}`, "layout");
}

// ---------------------------------------------------------------------------
// Criação (documentos editáveis; uploads de arquivo vão por /api/upload)
// ---------------------------------------------------------------------------
const createSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(200),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(categoryKeys),
  template: z.string().optional(),
  tags: z.string().optional(),
});

export async function createDocument(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { projectId, title, description, category, template, tags } = parsed.data;

  try {
    await assertCanEdit(user, projectId);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const html = sanitizeDocumentHtml(await templateHtml(template, projectId, user.organizationId));
  const doc = await withUniqueCode(projectId, (code) => db.document.create({
    data: {
      projectId,
      code,
      title,
      description: description || null,
      category,
      kind: "EDITOR",
      tags: normalizeTags(tags),
      createdById: user.id,
      versions: {
        create: {
          major: 1,
          minor: 0,
          changeSummary: "Criação do documento",
          contentHtml: html,
          contentText: htmlToText(html),
          createdById: user.id,
        },
      },
    },
  }));
  await audit({
    userId: user.id,
    projectId,
    action: "DOCUMENT_CREATED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    details: { title: doc.title, code: doc.code },
  });
  redirect(`/documents/${doc.id}/edit`);
}


// ---------------------------------------------------------------------------
// Metadados e status
// ---------------------------------------------------------------------------
const metaSchema = z.object({
  title: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(200),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(categoryKeys),
  tags: z.string().optional(),
});

export async function updateDocumentMeta(
  documentId: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = metaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const doc = await loadDocument(documentId, user);
    await assertCanEdit(user, doc.projectId);
    await db.document.update({
      where: { id: documentId },
      data: {
        title: parsed.data.title,
        description: parsed.data.description || null,
        category: parsed.data.category,
        tags: normalizeTags(parsed.data.tags),
      },
    });
    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: "DOCUMENT_UPDATED",
      entityType: "DOCUMENT",
      entityId: documentId,
    });
    revalidateDoc(doc.projectId, documentId);
    return { ok: true, message: "Informações atualizadas." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Fluxo de status: editores podem mover entre Rascunho e Em revisão.
 * Aprovar ou marcar como obsoleto exige ser responsável (OWNER) do projeto.
 */
export async function changeDocumentStatus(documentId: string, status: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    z.enum(statusKeys).parse(status);
    const doc = await loadDocument(documentId, user);
    const blockedByPlan = await featureBlock(user.organizationId, "approval");
    if (blockedByPlan) return { ok: false, error: blockedByPlan };
    const access = await getProjectAccess(user, doc.projectId);
    const needsManager = status === "APROVADO" || status === "OBSOLETO" || doc.status === "APROVADO";
    if (!access.canEdit || (needsManager && !access.canManage)) {
      return { ok: false, error: "Apenas o responsável pelo projeto pode aprovar ou tornar obsoleto." };
    }
    await db.document.update({ where: { id: documentId }, data: { status } });
    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: "DOCUMENT_STATUS_CHANGED",
      entityType: "DOCUMENT",
      entityId: documentId,
      details: { from: doc.status, to: status, title: doc.title },
    });
    await notifyStatusChange({ documentId, actorId: user.id, actorName: user.name, to: status });
    revalidateDoc(doc.projectId, documentId);
    return { ok: true, message: `Status alterado para "${DOCUMENT_STATUS[status as keyof typeof DOCUMENT_STATUS].label}".` };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteDocument(documentId: string): Promise<ActionResult> {
  const user = await requireUser();
  const doc = await loadDocument(documentId, user);
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canManage) return { ok: false, error: "Apenas o responsável pelo projeto pode excluir documentos." };
  // Exclusão lógica: o histórico permanece no banco para auditoria.
  await db.document.update({ where: { id: documentId }, data: { deletedAt: new Date() } });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "DOCUMENT_DELETED",
    entityType: "DOCUMENT",
    entityId: documentId,
    details: { title: doc.title, code: doc.code },
  });
  revalidatePath(`/projects/${doc.projectId}`, "layout");
  redirect(`/projects/${doc.projectId}`);
}

// ---------------------------------------------------------------------------
// Versionamento
// ---------------------------------------------------------------------------
const saveSchema = z.object({
  documentId: z.string().min(1),
  baseVersionId: z.string().min(1),
  html: z.string().max(5_000_000, "Documento muito grande."),
  changeSummary: z.string().trim().min(3, "Descreva brevemente o que foi alterado.").max(500),
  bump: z.enum(["major", "minor"]),
});

export type SaveVersionResult =
  | { kind: "published"; versionId: string; label: string }
  | { kind: "pending"; requestId: string };

/**
 * Publica uma nova versão de um documento editável. Nunca sobrescreve versões anteriores.
 * Editores (quem não é responsável pelo projeto) não publicam direto: a alteração vira
 * uma proposta que o responsável aprova ou recusa.
 */
export async function saveDocumentVersion(
  input: z.infer<typeof saveSchema>,
): Promise<ActionResult<SaveVersionResult>> {
  const user = await requireUser();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { documentId, baseVersionId, html, changeSummary, bump } = parsed.data;

  try {
    const doc = await loadDocument(documentId, user);
    if (doc.kind !== "EDITOR") return { ok: false, error: "Este documento é um arquivo; envie uma nova versão por upload." };
    const access = await assertCanEdit(user, doc.projectId);

    if (isLockedByOther(doc, user)) {
      return { ok: false, error: "Outra pessoa está editando este documento no momento." };
    }

    const latest = await getLatestVersion(documentId);
    if (latest && latest.id !== baseVersionId) {
      return {
        ok: false,
        error: `Uma nova versão (${versionLabel(latest)}) foi publicada enquanto você editava. Copie suas alterações, recarregue a página e aplique novamente.`,
      };
    }

    const clean = sanitizeDocumentHtml(html);
    if (latest && latest.contentHtml === clean) {
      return { ok: false, error: "Nenhuma alteração encontrada em relação à versão atual." };
    }

    // Sem o fluxo de aprovação (plano Essencial), editores publicam direto.
    if (!access.canManage && latest && (await hasFeature(user.organizationId, "approval"))) {
      const request = await submitChangeRequest({
        user,
        doc,
        baseVersionId: latest.id,
        changeSummary,
        bump,
        content: { contentHtml: clean, contentText: htmlToText(clean) },
      });
      revalidateDoc(doc.projectId, documentId);
      revalidatePath("/");
      return { ok: true, data: { kind: "pending", requestId: request.id } };
    }

    const next = bumpVersion(latest, bump);
    const version = await db.$transaction(async (tx) => {
      const v = await tx.documentVersion.create({
        data: {
          documentId,
          ...next,
          changeSummary,
          contentHtml: clean,
          contentText: htmlToText(clean),
          createdById: user.id,
        },
      });
      await tx.document.update({
        where: { id: documentId },
        data: {
          // Um documento aprovado que recebe alterações volta para revisão.
          status: doc.status === "APROVADO" ? "EM_REVISAO" : doc.status,
          lockedById: null,
          lockedAt: null,
        },
      });
      return v;
    });

    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: "VERSION_CREATED",
      entityType: "VERSION",
      entityId: version.id,
      details: { title: doc.title, version: versionLabel(version), changeSummary },
    });
    // Quem publicou já conhece a versão nova: não recebe o aviso de "mudou desde a sua leitura".
    await markDocumentRead(user.id, documentId, version.id);
    revalidateDoc(doc.projectId, documentId);
    return { ok: true, data: { kind: "published", versionId: version.id, label: versionLabel(version) } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Restaura uma versão antiga criando uma NOVA versão com o mesmo conteúdo (histórico preservado). */
export async function restoreVersion(versionId: string): Promise<ActionResult> {
  const user = await requireUser();
  const old = await db.documentVersion.findUnique({ where: { id: versionId }, include: { document: true } });
  if (!old || old.document.deletedAt) return { ok: false, error: "Versão não encontrada." };
  const doc = old.document;
  let canManage = false;
  try {
    canManage = (await assertCanEdit(user, doc.projectId)).canManage;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (isLockedByOther(doc, user)) return { ok: false, error: "Outra pessoa está editando este documento." };

  const latest = await getLatestVersion(doc.id);
  if (latest?.id === old.id) return { ok: false, error: "Esta já é a versão atual." };

  if (!canManage && latest && (await hasFeature(user.organizationId, "approval"))) {
    // Editor: restaurar também passa pela aprovação do responsável.
    const request = await submitChangeRequest({
      user,
      doc,
      baseVersionId: latest.id,
      changeSummary: `Restauração da ${versionLabel(old)}`,
      bump: "minor",
      content:
        old.storageKey && old.fileName && old.mimeType && old.fileSize !== null && old.checksum
          ? { fileName: old.fileName, mimeType: old.mimeType, fileSize: old.fileSize, storageKey: old.storageKey, checksum: old.checksum }
          : { contentHtml: old.contentHtml ?? "<p></p>", contentText: old.contentText ?? "" },
    });
    revalidateDoc(doc.projectId, doc.id);
    redirect(`/documents/${doc.id}/changes/${request.id}`);
  }
  const next = bumpVersion(latest, "minor");
  const version = await db.documentVersion.create({
    data: {
      documentId: doc.id,
      ...next,
      changeSummary: `Restauração da ${versionLabel(old)}`,
      contentHtml: old.contentHtml,
      contentText: old.contentText,
      fileName: old.fileName,
      mimeType: old.mimeType,
      fileSize: old.fileSize,
      storageKey: old.storageKey,
      checksum: old.checksum,
      createdById: user.id,
    },
  });
  // Mesmo comportamento de publicar: documento aprovado alterado volta para revisão.
  await db.document.update({
    where: { id: doc.id },
    data: { status: doc.status === "APROVADO" ? "EM_REVISAO" : doc.status, updatedAt: new Date() },
  });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "VERSION_RESTORED",
    entityType: "VERSION",
    entityId: version.id,
    details: { title: doc.title, from: versionLabel(old), version: versionLabel(version) },
  });
  revalidateDoc(doc.projectId, doc.id);
  redirect(`/documents/${doc.id}`);
}

// ---------------------------------------------------------------------------
// Bloqueio de edição (evita duas pessoas editando ao mesmo tempo)
// ---------------------------------------------------------------------------
function isLockActive(doc: { lockedById: string | null; lockedAt: Date | null }) {
  return !!doc.lockedById && !!doc.lockedAt && Date.now() - doc.lockedAt.getTime() < LOCK_TIMEOUT_MS;
}

function isLockedByOther(doc: { lockedById: string | null; lockedAt: Date | null }, user: CurrentUser) {
  return isLockActive(doc) && doc.lockedById !== user.id;
}

export async function acquireLock(
  documentId: string,
): Promise<ActionResult<{ lockedBy?: string; lockedAt?: string }>> {
  const user = await requireUser();
  const doc = await db.document.findFirst({
    where: { id: documentId, deletedAt: null, project: visibleProjects(user) },
    include: { lockedBy: { select: { name: true } } },
  });
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) return { ok: false, error: "Você não tem permissão para editar este documento." };

  if (isLockedByOther(doc, user)) {
    return {
      ok: false,
      error: `${doc.lockedBy?.name ?? "Outra pessoa"} está editando este documento desde ${doc.lockedAt?.toLocaleTimeString("pt-BR")}.`,
    };
  }
  await db.document.update({ where: { id: documentId }, data: { lockedById: user.id, lockedAt: new Date() } });
  return { ok: true };
}

export async function releaseLock(documentId: string): Promise<ActionResult> {
  const user = await requireUser();
  await db.document.updateMany({
    where: { id: documentId, lockedById: user.id },
    data: { lockedById: null, lockedAt: null },
  });
  return { ok: true };
}

/** Responsável pelo projeto pode liberar um bloqueio esquecido. */
export async function forceUnlock(documentId: string): Promise<ActionResult> {
  const user = await requireUser();
  const doc = await loadDocument(documentId, user);
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canManage) return { ok: false, error: "Apenas o responsável pelo projeto pode liberar o bloqueio." };
  await db.document.update({ where: { id: documentId }, data: { lockedById: null, lockedAt: null } });
  revalidateDoc(doc.projectId, documentId);
  return { ok: true, message: "Bloqueio liberado." };
}

// ---------------------------------------------------------------------------
// Comentários
// ---------------------------------------------------------------------------
export async function addComment(
  documentId: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z
    .object({ body: z.string().trim().min(1, "Escreva um comentário.").max(4000), versionId: z.string().optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  // Pode comentar quem consegue ver o projeto; numa aba antiga o acesso pode já ter sido retirado.
  const doc = await loadDocument(documentId, user).catch(() => null);
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const comment = await db.comment.create({
    data: { documentId, authorId: user.id, body: parsed.data.body, versionId: parsed.data.versionId || null },
  });
  await notifyComment({ documentId, actorId: user.id, actorName: user.name, body: comment.body });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "COMMENT_CREATED",
    entityType: "COMMENT",
    entityId: comment.id,
    details: { title: doc.title },
  });
  revalidatePath(`/documents/${documentId}`);
  return { ok: true };
}

export type CommentReply = { id: string; body: string; author: string; authorId: string; createdAt: string };

export type InlineComment = {
  id: string;
  body: string;
  quote: string | null;
  quotePrefix?: string | null;
  quoteSuffix?: string | null;
  /** Texto proposto para o trecho (ex.: vindo de uma reunião), aplicado com um clique no editor. */
  suggestion?: string | null;
  suggestionMode?: "replace" | "insert_after" | null;
  resolved: boolean;
  aiGenerated: boolean;
  createdAt: string;
  author: string;
  replies: CommentReply[];
};

/**
 * Comentário ancorado em um trecho do texto, criado de dentro do editor.
 * O editor marca o trecho com `<span data-comment-id="...">`; a marca vai para o documento na próxima versão publicada.
 */
export async function addInlineComment(input: {
  documentId: string;
  versionId: string;
  body: string;
  quote: string;
  /** Texto logo antes/depois do trecho (comentários feitos na visualização). */
  prefix?: string;
  suffix?: string;
}): Promise<ActionResult<InlineComment>> {
  const user = await requireUser();
  const parsed = z
    .object({
      documentId: z.string().min(1),
      versionId: z.string().min(1),
      body: z.string().trim().min(1, "Escreva um comentário.").max(4000),
      quote: z.string().trim().min(1, "Selecione um trecho do texto.").transform((q) => (q.length > 500 ? `${q.slice(0, 497)}...` : q)),
      prefix: z.string().max(200).optional(),
      suffix: z.string().max(200).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const doc = await loadDocument(parsed.data.documentId, user).catch(() => null);
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const version = await db.documentVersion.findFirst({ where: { id: parsed.data.versionId, documentId: doc.id }, select: { id: true } });
  if (!version) return { ok: false, error: "Versão não encontrada." };
  const comment = await db.comment.create({
    data: {
      documentId: doc.id,
      versionId: version.id,
      authorId: user.id,
      body: parsed.data.body,
      quote: parsed.data.quote,
      quotePrefix: parsed.data.prefix || null,
      quoteSuffix: parsed.data.suffix || null,
    },
  });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "COMMENT_CREATED",
    entityType: "COMMENT",
    entityId: comment.id,
    details: { title: doc.title, quote: parsed.data.quote },
  });
  await notifyComment({ documentId: doc.id, actorId: user.id, actorName: user.name, body: comment.body, quote: comment.quote });
  revalidatePath(`/documents/${doc.id}`);
  return {
    ok: true,
    data: {
      id: comment.id,
      body: comment.body,
      quote: comment.quote,
      resolved: false,
      aiGenerated: false,
      createdAt: comment.createdAt.toISOString(),
      author: user.name,
      replies: [],
    },
  };
}

/** Responde a um comentário (conversa). Qualquer pessoa com acesso ao documento pode responder. */
export async function replyToComment(input: { commentId: string; body: string }): Promise<ActionResult<CommentReply>> {
  const user = await requireUser();
  const parsed = z.object({ commentId: z.string().min(1), body: z.string().trim().min(1, "Escreva a resposta.").max(4000) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const parent = await db.comment.findUnique({ where: { id: parsed.data.commentId }, include: { document: true } });
  if (!parent || parent.document.deletedAt) return { ok: false, error: "Comentário não encontrado." };
  if (!(await getProjectAccess(user, parent.document.projectId)).canView) return { ok: false, error: "Comentário não encontrado." };
  // Respostas sempre ficam no comentário raiz (um nível de conversa).
  const rootId = parent.parentId ?? parent.id;
  const reply = await db.comment.create({
    data: { documentId: parent.documentId, parentId: rootId, authorId: user.id, body: parsed.data.body, versionId: parent.versionId },
  });
  // Responder reabre uma conversa resolvida: alguém ainda tem algo a dizer.
  await db.comment.updateMany({ where: { id: rootId, resolved: true }, data: { resolved: false } });
  await audit({
    userId: user.id,
    projectId: parent.document.projectId,
    action: "COMMENT_CREATED",
    entityType: "COMMENT",
    entityId: reply.id,
    details: { title: parent.document.title, reply: true },
  });
  await notifyComment({ documentId: parent.documentId, actorId: user.id, actorName: user.name, body: reply.body, parentId: rootId });
  revalidatePath(`/documents/${parent.documentId}`);
  return { ok: true, data: { id: reply.id, body: reply.body, author: user.name, authorId: user.id, createdAt: reply.createdAt.toISOString() } };
}

/** Exclui um comentário: o autor ou o responsável pelo projeto. */
export async function deleteComment(commentId: string): Promise<ActionResult> {
  const user = await requireUser();
  const comment = await db.comment.findUnique({ where: { id: commentId }, include: { document: true } });
  if (!comment) return { ok: false, error: "Comentário não encontrado." };
  const access = await getProjectAccess(user, comment.document.projectId);
  if (!access.canView) return { ok: false, error: "Comentário não encontrado." };
  if (comment.authorId !== user.id && !access.canManage) return { ok: false, error: "Só quem escreveu ou o responsável pelo projeto pode excluir." };
  await db.comment.delete({ where: { id: commentId } });
  await audit({
    userId: user.id,
    projectId: comment.document.projectId,
    action: "COMMENT_DELETED",
    entityType: "COMMENT",
    entityId: comment.id,
    details: { title: comment.document.title, body: comment.body.slice(0, 200) },
  });
  revalidatePath(`/documents/${comment.documentId}`);
  return { ok: true };
}

export async function toggleCommentResolved(commentId: string): Promise<ActionResult> {
  const user = await requireUser();
  const comment = await db.comment.findUnique({ where: { id: commentId }, include: { document: true } });
  if (!comment) return { ok: false, error: "Comentário não encontrado." };
  const access = await getProjectAccess(user, comment.document.projectId);
  if (!access.canView) return { ok: false, error: "Comentário não encontrado." };
  if (!access.canEdit && comment.authorId !== user.id) return { ok: false, error: "Sem permissão." };
  await db.comment.update({ where: { id: commentId }, data: { resolved: !comment.resolved } });
  revalidatePath(`/documents/${comment.documentId}`);
  return { ok: true };
}
