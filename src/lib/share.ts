import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { hasFeature } from "./plan";

/** Prazos oferecidos ao criar um link (em dias; null = sem expiração). */
export const SHARE_EXPIRY_OPTIONS = [7, 30, 90, null] as const;

/** Token aleatório de 192 bits, seguro para URL (impossível de adivinhar). */
export function newShareToken() {
  return randomBytes(24).toString("base64url");
}

const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;

export type ResolvedShare =
  | { ok: false; reason: "not_found" | "revoked" | "expired" }
  | {
      ok: true;
      link: { id: string; token: string; allowDownload: boolean; allowQuestions: boolean; expiresAt: Date | null; pinned: boolean; createdBy: string; createdById: string };
      document: { id: string; code: string; title: string; description: string | null; kind: string; status: string; projectName: string; organizationId: string };
      version: {
        id: string;
        major: number;
        minor: number;
        contentHtml: string | null;
        fileName: string | null;
        mimeType: string | null;
        fileSize: number | null;
        storageKey: string | null;
        createdAt: Date;
        createdBy: string;
      };
    };

/** Encontra o link e a versão que ele mostra. Não conta visualização (use registerShareView). */
export async function resolveShareLink(token: string): Promise<ResolvedShare> {
  if (!TOKEN_RE.test(token)) return { ok: false, reason: "not_found" };
  const link = await db.shareLink.findUnique({
    where: { token },
    include: { document: { include: { project: { select: { name: true, organizationId: true } } } }, createdBy: { select: { name: true } } },
  });
  if (!link || link.document.deletedAt) return { ok: false, reason: "not_found" };
  if (link.revokedAt) return { ok: false, reason: "revoked" };
  // Plano sem links públicos (ex.: rebaixado): os links existentes deixam de abrir.
  if (!(await hasFeature(link.document.project.organizationId, "publicLinks"))) return { ok: false, reason: "revoked" };
  if (link.expiresAt && link.expiresAt < new Date()) return { ok: false, reason: "expired" };

  const version = await db.documentVersion.findFirst({
    where: link.versionId ? { id: link.versionId, documentId: link.documentId } : { documentId: link.documentId },
    orderBy: [{ major: "desc" }, { minor: "desc" }],
    include: { createdBy: { select: { name: true } } },
  });
  if (!version) return { ok: false, reason: "not_found" };

  const d = link.document;
  return {
    ok: true,
    link: {
      id: link.id,
      token: link.token,
      allowDownload: link.allowDownload,
      allowQuestions: link.allowQuestions,
      expiresAt: link.expiresAt,
      pinned: Boolean(link.versionId),
      createdBy: link.createdBy.name,
      createdById: link.createdById,
    },
    document: { id: d.id, code: d.code, title: d.title, description: d.description, kind: d.kind, status: d.status, projectName: d.project.name, organizationId: d.project.organizationId },
    version: {
      id: version.id,
      major: version.major,
      minor: version.minor,
      contentHtml: version.contentHtml,
      fileName: version.fileName,
      mimeType: version.mimeType,
      fileSize: version.fileSize,
      storageKey: version.storageKey,
      createdAt: version.createdAt,
      createdBy: version.createdBy.name,
    },
  };
}

export async function registerShareView(linkId: string) {
  await db.shareLink.update({ where: { id: linkId }, data: { views: { increment: 1 }, lastViewedAt: new Date() } }).catch(() => {});
}

/** Links ativos de um documento (para a janela "Compartilhar"). */
export async function getActiveShareLinks(documentId: string) {
  const links = await db.shareLink.findMany({
    where: { documentId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { id: true, name: true } },
      version: { select: { major: true, minor: true } },
      questions: { orderBy: { createdAt: "desc" }, take: 30, select: { id: true, question: true, answer: true, createdAt: true } },
      _count: { select: { questions: true } },
    },
  });
  return links.map((l) => ({
    id: l.id,
    token: l.token,
    allowDownload: l.allowDownload,
    allowQuestions: l.allowQuestions,
    questionCount: l._count.questions,
    questions: l.questions.map((q) => ({ id: q.id, question: q.question, answer: q.answer, createdAt: q.createdAt.toISOString() })),
    expiresAt: l.expiresAt?.toISOString() ?? null,
    createdAt: l.createdAt.toISOString(),
    views: l.views,
    lastViewedAt: l.lastViewedAt?.toISOString() ?? null,
    createdBy: l.createdBy.name,
    createdById: l.createdBy.id,
    pinnedVersion: l.version ? `v${l.version.major}.${l.version.minor}` : null,
  }));
}

export type ShareLinkItem = Awaited<ReturnType<typeof getActiveShareLinks>>[number];
