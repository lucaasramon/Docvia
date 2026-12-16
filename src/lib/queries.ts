import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { db } from "./db";
import { requireUser } from "./auth";
import { getProjectAccess, visibleProjects } from "./permissions";

/** Carrega projeto + acesso do usuário atual (memoizado por requisição). */
export const getProjectContext = cache(async (projectId: string) => {
  const user = await requireUser();
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      createdBy: { select: { name: true } },
      favorites: { where: { userId: user.id }, select: { id: true } },
    },
  });
  if (!project || project.organizationId !== user.organizationId) notFound();
  const access = await getProjectAccess(user, projectId);
  if (!access.canView) notFound();
  return { user, project, access };
});

/** Carrega documento + versões + acesso. */
export const getDocumentContext = cache(async (documentId: string) => {
  const user = await requireUser();
  const document = await db.document.findFirst({
    where: { id: documentId, deletedAt: null, project: visibleProjects(user) },
    include: {
      project: { select: { id: true, name: true, code: true, status: true } },
      createdBy: { select: { name: true } },
      lockedBy: { select: { id: true, name: true } },
      versions: {
        orderBy: [{ major: "desc" }, { minor: "desc" }],
        select: {
          id: true, major: true, minor: true, changeSummary: true, createdAt: true,
          fileName: true, fileSize: true, mimeType: true,
          createdBy: { select: { name: true } },
        },
      },
    },
  });
  if (!document) notFound();
  const access = await getProjectAccess(user, document.projectId);
  return { user, document, access };
});

/** Comentários do documento já organizados em conversas (raiz + respostas), mais recentes primeiro. */
export async function getDocumentComments(documentId: string) {
  const rows = await db.comment.findMany({
    where: { documentId, parentId: null },
    include: {
      author: { select: { name: true } },
      version: { select: { major: true, minor: true } },
      replies: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((c) => ({
    id: c.id,
    body: c.body,
    quote: c.quote,
    quotePrefix: c.quotePrefix,
    quoteSuffix: c.quoteSuffix,
    suggestion: c.suggestion,
    suggestionMode: c.suggestionMode as "replace" | "insert_after" | null,
    resolved: c.resolved,
    aiGenerated: c.aiGenerated,
    createdAt: c.createdAt.toISOString(),
    author: c.author.name,
    authorId: c.authorId,
    versionLabel: c.version ? `v${c.version.major}.${c.version.minor}` : null,
    replies: c.replies.map((r) => ({ id: r.id, body: r.body, author: r.author.name, authorId: r.authorId, createdAt: r.createdAt.toISOString() })),
  }));
}

export type DocumentCommentThread = Awaited<ReturnType<typeof getDocumentComments>>[number];
