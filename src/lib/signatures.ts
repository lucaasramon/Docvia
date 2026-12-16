import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { appUrl, sendMail } from "./mail";
import { notify } from "./notifications";
import { formatDateTime, versionLabel } from "./utils";

/**
 * Assinatura de documentos em etapas (hierarquia):
 * - etapa 1, 2, 3... — cada uma só é enviada depois que TODOS da etapa anterior aprovaram/assinaram;
 * - cada pessoa recebe um link pessoal por e-mail (funciona sem login, também para clientes de fora);
 * - uma recusa encerra o pedido e avisa quem enviou.
 */

export const SIGNATURE_REQUEST_STATUS = {
  EM_ANDAMENTO: { label: "Em andamento", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  CONCLUIDA: { label: "Concluída", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  RECUSADA: { label: "Recusada", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  CANCELADA: { label: "Cancelada", className: "bg-slate-100 text-slate-600 ring-slate-200" },
} as const;

export const SIGNER_STATUS = {
  AGUARDANDO: { label: "Aguardando etapa anterior", className: "bg-slate-100 text-slate-500 ring-slate-200" },
  PENDENTE: { label: "Pendente", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  ASSINADO: { label: "Assinado", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  RECUSADO: { label: "Recusou", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  CANCELADO: { label: "Cancelado", className: "bg-slate-100 text-slate-500 ring-slate-200" },
} as const;

export const SIGNER_ROLES = {
  APROVADOR: { label: "Aprovação", verb: "aprovar", done: "Aprovado" },
  SIGNATARIO: { label: "Assinatura", verb: "assinar", done: "Assinado" },
} as const;
export type SignerRole = keyof typeof SIGNER_ROLES;

export const newSignerToken = () => randomBytes(24).toString("base64url");

/** Impressão digital do conteúdo assinado: muda se uma vírgula mudar. */
export function contentHashOf(version: { contentHtml: string | null; checksum: string | null }) {
  if (version.checksum) return version.checksum; // arquivos já guardam o sha256
  return createHash("sha256").update(version.contentHtml ?? "").digest("hex");
}

export async function signingUrl(token: string) {
  return `${await appUrl()}/assinar/${token}`;
}

/** Envia a etapa: quem estava "aguardando" passa a "pendente" e recebe o e-mail (e o aviso no sistema). */
export async function activateStage(requestId: string, stage: number, actorId: string | null) {
  const request = await db.signatureRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: {
      document: { select: { id: true, code: true, title: true, project: { select: { organizationId: true } } } },
      version: { select: { major: true, minor: true } },
      createdBy: { select: { name: true } },
      signers: { where: { stage, status: "AGUARDANDO" } },
    },
  });
  const now = new Date();
  await db.signatureSigner.updateMany({ where: { requestId, stage, status: "AGUARDANDO" }, data: { status: "PENDENTE", sentAt: now } });
  await db.signatureRequest.update({ where: { id: requestId }, data: { currentStage: stage } });

  const docName = `${request.document.code} — ${request.document.title} (${versionLabel(request.version)})`;
  for (const s of request.signers) {
    await sendSignerEmail({ signer: s, docName, senderName: request.createdBy.name, message: request.message, organizationId: request.document.project.organizationId });
    if (s.userId) {
      await notify([s.userId], actorId, {
        type: "SIGNATURE",
        title: `${request.createdBy.name} pediu sua ${s.role === "APROVADOR" ? "aprovação" : "assinatura"}: ${request.document.code} — ${request.document.title}`,
        body: request.message,
        link: `/assinar/${s.token}`,
      });
    }
  }
}

export async function sendSignerEmail(params: {
  signer: { name: string; email: string; role: string; token: string };
  docName: string;
  senderName: string;
  message: string | null;
  reminder?: boolean;
  organizationId?: string;
}) {
  const { signer } = params;
  const approving = signer.role === "APROVADOR";
  const url = await signingUrl(signer.token);
  return sendMail({
    organizationId: params.organizationId,
    to: signer.email,
    subject: `${params.reminder ? "Lembrete: " : ""}${approving ? "Aprovação" : "Assinatura"} pendente — ${params.docName}`,
    eyebrow: params.reminder ? "Lembrete" : approving ? "Aprovação pendente" : "Assinatura pendente",
    title: approving ? "Seu pedido de aprovação chegou" : "Você tem um documento para assinar",
    paragraphs: [`Olá, ${signer.name}.`, `${params.senderName} pediu que você ${approving ? "aprove" : "assine"} o documento abaixo. Não é preciso ter conta na Docvia.`],
    quote: params.message ? { text: params.message, author: params.senderName } : undefined,
    details: [
      { label: "Documento", value: params.docName },
      { label: "Enviado por", value: params.senderName },
    ],
    button: { label: approving ? "Ler e aprovar" : "Ler e assinar", url },
    footer: "Este link é pessoal. Não encaminhe este e-mail. Se não reconhece este pedido, ignore a mensagem.",
  });
}

/**
 * Depois de cada assinatura/aprovação: se a etapa terminou, envia a próxima;
 * se era a última, conclui o pedido e avisa todo mundo.
 */
export async function advanceRequest(requestId: string, actorId: string | null) {
  const request = await db.signatureRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: {
      signers: true,
      document: { select: { id: true, code: true, title: true, project: { select: { organizationId: true } } } },
      version: { select: { major: true, minor: true } },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });
  if (request.status !== "EM_ANDAMENTO") return;
  const current = request.signers.filter((s) => s.stage === request.currentStage);
  if (current.some((s) => s.status !== "ASSINADO")) return;

  const next = request.signers.filter((s) => s.stage > request.currentStage).map((s) => s.stage);
  if (next.length) {
    await activateStage(requestId, Math.min(...next), actorId);
    return;
  }

  await db.signatureRequest.update({ where: { id: requestId }, data: { status: "CONCLUIDA", completedAt: new Date() } });
  const docName = `${request.document.code} — ${request.document.title} (${versionLabel(request.version)})`;
  await notify([request.createdBy.id], actorId, {
    type: "SIGNATURE",
    title: `Todas as assinaturas de ${request.document.code} — ${request.document.title} foram concluídas`,
    body: `${request.signers.length} pessoa(s) aprovaram/assinaram.`,
    link: `/documents/${request.document.id}/signatures`,
  });
  // Cada participante recebe o comprovante (link pessoal para o PDF com a página de assinaturas).
  for (const s of request.signers) {
    await sendMail({
      organizationId: request.document.project.organizationId,
      to: s.email,
      subject: `Concluído: ${docName}`,
      eyebrow: "Concluído",
      tone: "success",
      title: "Documento assinado por todos",
      paragraphs: [`Olá, ${s.name}.`, "Todas as aprovações e assinaturas foram concluídas. Baixe o documento com a página de assinaturas no botão abaixo."],
      details: [{ label: "Documento", value: docName }],
      button: { label: "Baixar documento assinado", url: `${await signingUrl(s.token)}/pdf` },
    });
  }
  await sendMail({
    organizationId: request.document.project.organizationId,
    to: request.createdBy.email,
    subject: `Concluído: ${docName}`,
    eyebrow: "Concluído",
    tone: "success",
    title: "Documento assinado por todos",
    paragraphs: ["Todas as aprovações e assinaturas do pedido que você enviou foram concluídas."],
    details: [{ label: "Documento", value: docName }],
    button: { label: "Ver assinaturas", url: `${await appUrl()}/documents/${request.document.id}/signatures` },
  });
}

/** Avisa quem enviou que alguém recusou (o pedido é encerrado). */
export async function notifyDeclined(requestId: string, signer: { name: string; declineReason: string | null }, actorId: string | null) {
  const request = await db.signatureRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: { document: { select: { id: true, code: true, title: true, project: { select: { organizationId: true } } } }, createdBy: { select: { id: true, email: true } } },
  });
  const link = `/documents/${request.document.id}/signatures`;
  await notify([request.createdBy.id], actorId, {
    type: "SIGNATURE",
    title: `${signer.name} recusou ${request.document.code} — ${request.document.title}`,
    body: signer.declineReason,
    link,
  });
  await sendMail({
    organizationId: request.document.project.organizationId,
    to: request.createdBy.email,
    subject: `Recusado: ${request.document.code} — ${request.document.title}`,
    eyebrow: "Recusado",
    tone: "danger",
    title: `${signer.name} recusou o documento`,
    paragraphs: ["O pedido de assinatura foi encerrado. Ajuste o documento e envie um novo pedido."],
    quote: { text: signer.declineReason ?? "Motivo não informado", author: signer.name },
    details: [{ label: "Documento", value: `${request.document.code} — ${request.document.title}` }],
    button: { label: "Ver pedido", url: `${await appUrl()}${link}` },
  });
}

/** HTML da página de assinaturas (anexada ao PDF do documento assinado). */
export function signaturePageHtml(request: {
  id: string;
  contentHash: string;
  createdAt: Date;
  completedAt: Date | null;
  status: string;
  createdBy: string;
  signers: { stage: number; role: string; name: string; email: string; status: string; signedAt: Date | null; signatureName: string | null; signatureImage: string | null; ip: string | null }[];
}) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const rows = [...request.signers]
    .sort((a, b) => a.stage - b.stage)
    .map((s) => {
      const st = SIGNER_STATUS[s.status as keyof typeof SIGNER_STATUS]?.label ?? s.status;
      const signature = s.signatureImage ? `<p><img src="${s.signatureImage}" width="160"></p>` : s.signatureName ? `<p><em>${esc(s.signatureName)}</em></p>` : "";
      return `<tr><td><p>${s.stage}</p></td><td><p>${SIGNER_ROLES[s.role as SignerRole]?.label ?? s.role}</p></td><td><p><strong>${esc(s.name)}</strong></p><p>${esc(s.email)}</p></td><td><p>${st}</p>${s.signedAt ? `<p>${formatDateTime(s.signedAt)}</p>` : ""}${s.ip ? `<p>IP ${esc(s.ip)}</p>` : ""}</td><td>${signature}</td></tr>`;
    })
    .join("");
  return `<hr><h1>Página de assinaturas</h1>
<p>Pedido ${esc(request.id)} · enviado por ${esc(request.createdBy)} em ${formatDateTime(request.createdAt)}${request.completedAt ? ` · concluído em ${formatDateTime(request.completedAt)}` : ""}.</p>
<p>Impressão digital do conteúdo assinado (SHA-256): ${esc(request.contentHash)}</p>
<table><tbody><tr><th><p>Etapa</p></th><th><p>Tipo</p></th><th><p>Pessoa</p></th><th><p>Situação</p></th><th><p>Assinatura</p></th></tr>${rows}</tbody></table>
<p>As etapas seguem a ordem da hierarquia: cada etapa só foi enviada depois que todos da etapa anterior concluíram.</p>`;
}
