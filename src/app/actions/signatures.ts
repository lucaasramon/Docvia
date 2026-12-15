"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { featureBlock, limitBlock } from "@/lib/plan";
import { audit } from "@/lib/audit";
import { getProjectAccess } from "@/lib/permissions";
import { getLatestVersion } from "@/lib/documents";
import { activateStage, advanceRequest, contentHashOf, newSignerToken, notifyDeclined, sendSignerEmail, signingUrl } from "@/lib/signatures";
import { checkRateLimit, registerHit } from "@/lib/rate-limit";
import { versionLabel } from "@/lib/utils";
import type { ActionResult } from "./types";

const personSchema = z.union([
  z.object({ userId: z.string().min(1) }),
  z.object({
    name: z.string().trim().min(3, "Informe o nome completo de cada pessoa.").max(120),
    email: z.string().trim().toLowerCase().email("E-mail inválido."),
  }),
]);

const createSchema = z.object({
  documentId: z.string().min(1),
  message: z.string().trim().max(1000).optional(),
  stages: z
    .array(
      z.object({
        role: z.enum(["APROVADOR", "SIGNATARIO"]),
        people: z.array(personSchema).min(1, "Cada etapa precisa de ao menos uma pessoa.").max(20),
      }),
    )
    .min(1, "Adicione ao menos uma pessoa para assinar.")
    .max(10, "No máximo 10 etapas."),
});

/** Envia a versão atual do documento para assinatura, em etapas (a etapa 1 recebe o e-mail na hora). */
export async function createSignatureRequest(input: z.infer<typeof createSchema>): Promise<ActionResult<{ requestId: string }>> {
  const user = await requireUser();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { documentId, message, stages } = parsed.data;

  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: { organizationId: user.organizationId } } });
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) return { ok: false, error: "Só editores e responsáveis do projeto enviam documentos para assinatura." };
  const blocked = (await featureBlock(user.organizationId, "signatures")) ?? (await limitBlock(user.organizationId, "signatures"));
  if (blocked) return { ok: false, error: blocked };
  if (doc.status === "OBSOLETO") return { ok: false, error: "Documento obsoleto não pode ser enviado para assinatura." };
  const version = await getLatestVersion(documentId);
  if (!version) return { ok: false, error: "O documento não tem versão publicada." };

  // Pessoas do sistema: nome e e-mail vêm do cadastro.
  const userIds = stages.flatMap((s) => s.people.flatMap((p) => ("userId" in p ? [p.userId] : [])));
  const users = await db.user.findMany({ where: { id: { in: userIds }, active: true, organizationId: user.organizationId }, select: { id: true, name: true, email: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  if (byId.size !== new Set(userIds).size) return { ok: false, error: "Alguma pessoa escolhida não está mais ativa no sistema." };

  const rows = stages.flatMap((stage, i) =>
    stage.people.map((p) => {
      const person = "userId" in p ? { ...byId.get(p.userId)!, userId: p.userId } : { name: p.name, email: p.email, userId: null };
      return { stage: i + 1, role: stage.role, name: person.name, email: person.email.toLowerCase(), userId: person.userId, token: newSignerToken() };
    }),
  );
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.email)) return { ok: false, error: `${r.email} aparece mais de uma vez. Cada pessoa participa uma vez só.` };
    seen.add(r.email);
  }

  const request = await db.signatureRequest.create({
    data: {
      documentId,
      versionId: version.id,
      contentHash: contentHashOf(version),
      message: message || null,
      createdById: user.id,
      signers: { create: rows },
    },
  });
  await activateStage(request.id, 1, user.id);
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "SIGNATURE_REQUESTED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    details: { title: doc.title, version: versionLabel(version), stages: stages.length, people: rows.length, requestId: request.id },
  });
  revalidatePath(`/documents/${documentId}`, "layout");
  return { ok: true, data: { requestId: request.id }, message: "Documento enviado para assinatura." };
}

async function loadForManagement(requestId: string) {
  const user = await requireUser();
  const request = await db.signatureRequest.findUnique({ where: { id: requestId }, include: { document: true } });
  if (!request || request.document.deletedAt) throw new Error("Pedido não encontrado.");
  const access = await getProjectAccess(user, request.document.projectId);
  if (request.createdById !== user.id && !access.canManage) throw new Error("Só quem enviou ou o responsável pelo projeto pode fazer isso.");
  return { user, request };
}

export async function cancelSignatureRequest(requestId: string): Promise<ActionResult> {
  try {
    const { user, request } = await loadForManagement(requestId);
    if (request.status !== "EM_ANDAMENTO") return { ok: false, error: "Este pedido já foi encerrado." };
    await db.$transaction([
      db.signatureRequest.update({ where: { id: requestId }, data: { status: "CANCELADA", cancelledAt: new Date() } }),
      db.signatureSigner.updateMany({ where: { requestId, status: { in: ["AGUARDANDO", "PENDENTE"] } }, data: { status: "CANCELADO" } }),
    ]);
    await audit({ userId: user.id, projectId: request.document.projectId, action: "SIGNATURE_CANCELLED", entityType: "DOCUMENT", entityId: request.documentId, details: { title: request.document.title, requestId } });
    revalidatePath(`/documents/${request.documentId}`, "layout");
    return { ok: true, message: "Pedido de assinatura cancelado." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Reenvia o e-mail para quem ainda não assinou (lembrete). Devolve também o link, para copiar. */
export async function resendSignatureEmail(signerId: string): Promise<ActionResult<{ url: string; emailStatus: string }>> {
  try {
    const signer = await db.signatureSigner.findUnique({
      where: { id: signerId },
      include: { request: { include: { document: { include: { project: { select: { organizationId: true } } } }, version: true, createdBy: { select: { name: true } } } } },
    });
    if (!signer) return { ok: false, error: "Pessoa não encontrada." };
    await loadForManagement(signer.requestId);
    if (signer.status !== "PENDENTE") return { ok: false, error: "Só é possível reenviar para quem está com assinatura pendente." };
    const r = signer.request;
    const mail = await sendSignerEmail({
      signer,
      docName: `${r.document.code} — ${r.document.title} (${versionLabel(r.version)})`,
      senderName: r.createdBy.name,
      message: r.message,
      reminder: true,
      organizationId: r.document.project.organizationId,
    });
    await db.signatureSigner.update({ where: { id: signerId }, data: { sentAt: new Date() } });
    return {
      ok: true,
      data: { url: await signingUrl(signer.token), emailStatus: mail.status },
      message: mail.status === "ENVIADO" ? `Lembrete enviado para ${signer.email}.` : "E-mail não configurado no servidor: copie o link e envie você mesmo.",
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ---------------------------------------------------------------------------
// Ações de quem assina (link pessoal, sem login)
// ---------------------------------------------------------------------------
/** Limite de tentativas por IP nas ações públicas de assinatura. */
function allowSignAttempt(ip: string) {
  const key = `sign:${ip}`;
  if (!checkRateLimit(key, 30).allowed) return false;
  registerHit(key, 60 * 60_000);
  return true;
}

async function clientInfo() {
  const h = await headers();
  return {
    ip: (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim().slice(0, 64),
    userAgent: (h.get("user-agent") ?? "").slice(0, 300),
  };
}

async function loadSignerForAction(token: string) {
  const signer = await db.signatureSigner.findUnique({ where: { token }, include: { request: { include: { document: true } } } });
  if (!signer || signer.request.document.deletedAt) throw new Error("Link de assinatura inválido.");
  if (signer.request.status !== "EM_ANDAMENTO") throw new Error("Este pedido de assinatura já foi encerrado.");
  if (signer.status === "AGUARDANDO") throw new Error("Ainda falta a aprovação de uma etapa anterior.");
  if (signer.status !== "PENDENTE") throw new Error("Você já respondeu a este pedido.");
  return signer;
}

const signSchema = z.object({
  token: z.string().min(10).max(100),
  name: z.string().trim().min(3, "Digite seu nome completo.").max(120),
  accept: z.literal(true, { error: "Confirme que leu e concorda com o documento." }),
  // Assinatura desenhada (opcional): PNG pequeno em data URL.
  image: z
    .string()
    .max(300_000, "A assinatura desenhada ficou grande demais. Limpe e desenhe de novo.")
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Assinatura desenhada inválida.")
    .optional(),
});

export async function signDocument(input: z.infer<typeof signSchema>): Promise<ActionResult> {
  const parsed = signSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const info = await clientInfo();
  if (!allowSignAttempt(info.ip)) return { ok: false, error: "Muitas tentativas. Tente de novo mais tarde." };
  try {
    const signer = await loadSignerForAction(parsed.data.token);
    // Atualiza só se ainda estiver pendente (evita assinar duas vezes em cliques repetidos).
    const updated = await db.signatureSigner.updateMany({
      where: { id: signer.id, status: "PENDENTE" },
      data: { status: "ASSINADO", signedAt: new Date(), signatureName: parsed.data.name, signatureImage: parsed.data.image ?? null, ...info },
    });
    if (!updated.count) return { ok: false, error: "Você já respondeu a este pedido." };
    const doc = signer.request.document;
    await audit({
      userId: signer.userId ?? signer.request.createdById,
      projectId: doc.projectId,
      action: "SIGNATURE_SIGNED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      details: { title: doc.title, signer: signer.name, email: signer.email, role: signer.role, external: !signer.userId, ip: info.ip, requestId: signer.requestId },
    });
    await advanceRequest(signer.requestId, signer.userId);
    revalidatePath(`/documents/${doc.id}`, "layout");
    return { ok: true, message: signer.role === "APROVADOR" ? "Aprovação registrada. Obrigado!" : "Assinatura registrada. Obrigado!" };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function declineSignature(input: { token: string; reason: string }): Promise<ActionResult> {
  const parsed = z
    .object({ token: z.string().min(10).max(100), reason: z.string().trim().min(3, "Explique o motivo em poucas palavras.").max(1000) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const info = await clientInfo();
  if (!allowSignAttempt(info.ip)) return { ok: false, error: "Muitas tentativas. Tente de novo mais tarde." };
  try {
    const signer = await loadSignerForAction(parsed.data.token);
    await db.$transaction([
      db.signatureSigner.update({ where: { id: signer.id }, data: { status: "RECUSADO", signedAt: new Date(), declineReason: parsed.data.reason, ...info } }),
      db.signatureRequest.update({ where: { id: signer.requestId }, data: { status: "RECUSADA", completedAt: new Date() } }),
      db.signatureSigner.updateMany({ where: { requestId: signer.requestId, status: { in: ["AGUARDANDO", "PENDENTE"] }, id: { not: signer.id } }, data: { status: "CANCELADO" } }),
    ]);
    const doc = signer.request.document;
    await audit({
      userId: signer.userId ?? signer.request.createdById,
      projectId: doc.projectId,
      action: "SIGNATURE_DECLINED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      details: { title: doc.title, signer: signer.name, email: signer.email, reason: parsed.data.reason, external: !signer.userId, requestId: signer.requestId },
    });
    await notifyDeclined(signer.requestId, { name: signer.name, declineReason: parsed.data.reason }, signer.userId);
    revalidatePath(`/documents/${doc.id}`, "layout");
    return { ok: true, message: "Recusa registrada. Quem enviou foi avisado." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
