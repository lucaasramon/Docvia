import "server-only";
import { db } from "./db";
import { DOCUMENT_STATUS } from "./constants";

type NewNotification = {
  type: "COMMENT" | "REPLY" | "MENTION" | "REVIEW_REQUESTED" | "STATUS_CHANGED" | "MEETING" | "CHANGE_REQUESTED" | "CHANGE_APPROVED" | "CHANGE_REJECTED" | "SIGNATURE" | "BPMN";
  title: string;
  body?: string | null;
  link: string;
};

/** Cria um aviso para cada pessoa (sem duplicar e nunca para quem fez a ação). */
export async function notify(userIds: Iterable<string | null | undefined>, actorId: string | null, n: NewNotification) {
  const ids = [...new Set([...userIds].filter((id): id is string => !!id && id !== actorId))];
  if (!ids.length) return;
  // Avisos levam título e trechos do documento: em projeto restrito, só membros e administradores recebem.
  const documentId = n.link.match(/^\/documents\/([^/?#]+)/)?.[1];
  const restricted = documentId
    ? await db.document.findFirst({ where: { id: documentId, project: { restricted: true } }, select: { projectId: true } })
    : null;
  const active = await db.user.findMany({
    where: {
      id: { in: ids },
      active: true,
      ...(restricted ? { OR: [{ role: "ADMIN" }, { memberships: { some: { projectId: restricted.projectId } } }] } : {}),
    },
    select: { id: true },
  });
  if (!active.length) return;
  await db.notification.createMany({
    data: active.map((u) => ({ userId: u.id, actorId, type: n.type, title: n.title, body: n.body?.slice(0, 280) ?? null, link: n.link })),
  });
}

/** Pessoas mencionadas com @Nome Completo no texto (só usuários ativos). */
export async function findMentionedUserIds(text: string, organizationId: string) {
  if (!text.includes("@")) return [];
  const users = await db.user.findMany({ where: { active: true, organizationId }, select: { id: true, name: true } });
  const lower = text.toLowerCase();
  return users.filter((u) => lower.includes(`@${u.name.toLowerCase()}`)).map((u) => u.id);
}

/**
 * Avisos de comentário:
 * - comentário novo → quem criou o documento e quem publicou a última versão;
 * - resposta → todas as pessoas que participam daquela conversa;
 * - menções (@Nome) → a pessoa mencionada, com destaque.
 */
export async function notifyComment(params: {
  documentId: string;
  actorId: string;
  actorName: string;
  body: string;
  quote?: string | null;
  parentId?: string | null;
}) {
  const doc = await db.document.findUnique({
    where: { id: params.documentId },
    select: {
      id: true,
      code: true,
      title: true,
      createdById: true,
      project: { select: { organizationId: true } },
      versions: { orderBy: [{ major: "desc" }, { minor: "desc" }], take: 1, select: { createdById: true } },
    },
  });
  if (!doc) return;
  const link = `/documents/${doc.id}`;
  const mentioned = await findMentionedUserIds(params.body, doc.project.organizationId);
  const excerpt = params.quote ? `Sobre “${params.quote.slice(0, 80)}”: ${params.body}` : params.body;

  if (mentioned.length) {
    await notify(mentioned, params.actorId, {
      type: "MENTION",
      title: `${params.actorName} mencionou você em ${doc.code} — ${doc.title}`,
      body: excerpt,
      link,
    });
  }

  let recipients: string[];
  if (params.parentId) {
    const thread = await db.comment.findMany({
      where: { OR: [{ id: params.parentId }, { parentId: params.parentId }] },
      select: { authorId: true },
    });
    recipients = thread.map((c) => c.authorId);
  } else {
    recipients = [doc.createdById, doc.versions[0]?.createdById].filter(Boolean) as string[];
  }
  await notify(
    recipients.filter((id) => !mentioned.includes(id)),
    params.actorId,
    {
      type: params.parentId ? "REPLY" : "COMMENT",
      title: params.parentId
        ? `${params.actorName} respondeu a um comentário em ${doc.code} — ${doc.title}`
        : `${params.actorName} comentou em ${doc.code} — ${doc.title}`,
      body: excerpt,
      link,
    },
  );
}

/**
 * Avisos de status:
 * - "Em revisão" → responsáveis pelo projeto (quem aprova);
 * - "Aprovado"/"Obsoleto"/volta para rascunho → autor e quem publicou a última versão.
 */
export async function notifyStatusChange(params: { documentId: string; actorId: string; actorName: string; to: string }) {
  const doc = await db.document.findUnique({
    where: { id: params.documentId },
    select: {
      id: true,
      code: true,
      title: true,
      projectId: true,
      createdById: true,
      versions: { orderBy: [{ major: "desc" }, { minor: "desc" }], take: 1, select: { createdById: true } },
    },
  });
  if (!doc) return;
  const link = `/documents/${doc.id}`;
  const label = DOCUMENT_STATUS[params.to as keyof typeof DOCUMENT_STATUS]?.label ?? params.to;

  if (params.to === "EM_REVISAO") {
    const owners = await db.projectMember.findMany({ where: { projectId: doc.projectId, role: "OWNER" }, select: { userId: true } });
    await notify(
      owners.map((o) => o.userId),
      params.actorId,
      { type: "REVIEW_REQUESTED", title: `${params.actorName} pediu a sua revisão: ${doc.code} — ${doc.title}`, body: "O documento está aguardando aprovação.", link },
    );
    return;
  }
  await notify([doc.createdById, doc.versions[0]?.createdById], params.actorId, {
    type: "STATUS_CHANGED",
    title: `${doc.code} — ${doc.title} agora está “${label}”`,
    body: `Alterado por ${params.actorName}.`,
    link,
  });
}
