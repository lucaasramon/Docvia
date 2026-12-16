import "server-only";
import { db } from "./db";
import { audit } from "./audit";
import { notify } from "./notifications";
import type { CurrentUser } from "./auth";
import { visibleProjects } from "@/lib/permissions";

/**
 * Fluxo de aprovação de alterações:
 * - Responsáveis pelo projeto (e administradores) publicam versões direto.
 * - Editores enviam uma PROPOSTA (ChangeRequest). O responsável recebe um aviso,
 *   compara com a versão atual e aprova (vira nova versão) ou recusa.
 */

export const CHANGE_STATUS = {
  PENDENTE: { label: "Aguardando aprovação", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  APROVADA: { label: "Aprovada", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  RECUSADA: { label: "Recusada", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  CANCELADA: { label: "Cancelada", className: "bg-slate-100 text-slate-600 ring-slate-200" },
} as const;
export type ChangeStatus = keyof typeof CHANGE_STATUS;

type ProposalContent =
  | { contentHtml: string; contentText: string }
  | { fileName: string; mimeType: string; fileSize: number; storageKey: string; checksum: string };

/** Quem aprova: responsáveis do projeto; sem nenhum, os administradores do sistema. */
export async function approverIds(projectId: string) {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { organizationId: true } });
  const owners = await db.projectMember.findMany({ where: { projectId, role: "OWNER", user: { active: true } }, select: { userId: true } });
  if (owners.length) return owners.map((o) => o.userId);
  const admins = await db.user.findMany({ where: { role: "ADMIN", active: true, organizationId: project?.organizationId }, select: { id: true } });
  return admins.map((a) => a.id);
}

/**
 * Registra uma proposta de alteração. Uma proposta pendente anterior da mesma pessoa
 * no mesmo documento é substituída (fica como "Cancelada"), para o responsável
 * sempre revisar a versão mais recente do trabalho dela.
 */
export async function submitChangeRequest(params: {
  user: CurrentUser;
  doc: { id: string; code: string; title: string; projectId: string };
  baseVersionId: string;
  changeSummary: string;
  bump: "major" | "minor";
  content: ProposalContent;
  action?: "EDIT" | "RESTORE";
}) {
  const { user, doc } = params;
  const request = await db.$transaction(async (tx) => {
    await tx.changeRequest.updateMany({
      where: { documentId: doc.id, createdById: user.id, status: "PENDENTE" },
      data: { status: "CANCELADA", reviewedAt: new Date(), reviewNote: "Substituída por uma proposta mais recente." },
    });
    const created = await tx.changeRequest.create({
      data: {
        documentId: doc.id,
        baseVersionId: params.baseVersionId,
        changeSummary: params.changeSummary,
        bump: params.bump,
        createdById: user.id,
        ...params.content,
      },
    });
    // Quem enviou para aprovação libera o documento para outras pessoas editarem.
    await tx.document.updateMany({
      where: { id: doc.id, lockedById: user.id },
      data: { lockedById: null, lockedAt: null },
    });
    return created;
  });

  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "CHANGE_REQUESTED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    details: { title: doc.title, changeSummary: params.changeSummary, requestId: request.id },
  });
  await notify(await approverIds(doc.projectId), user.id, {
    type: "CHANGE_REQUESTED",
    title: `${user.name} editou ${doc.code} — ${doc.title} e aguarda sua aprovação`,
    body: params.changeSummary,
    link: `/documents/${doc.id}/changes/${request.id}`,
  });
  return request;
}

/** Propostas pendentes em projetos que a pessoa aprova (administrador: todas). */
export async function pendingChangesForApprover(user: CurrentUser, take = 6) {
  const where =
    user.role === "ADMIN"
      ? { status: "PENDENTE", document: { deletedAt: null, project: visibleProjects(user) } }
      : {
          status: "PENDENTE",
          document: { deletedAt: null, project: { members: { some: { userId: user.id, role: "OWNER" } } } },
        };
  const [items, count] = await Promise.all([
    db.changeRequest.findMany({
      where,
      include: {
        createdBy: { select: { name: true } },
        document: { select: { id: true, code: true, title: true, project: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take,
    }),
    db.changeRequest.count({ where }),
  ]);
  return { items, count };
}
