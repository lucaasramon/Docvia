import "server-only";
import { LOCK_TIMEOUT_MS } from "./constants";
import { db } from "./db";

export async function nextDocumentCode(projectId: string) {
  // Usa o maior número já emitido (não a contagem), para não repetir códigos.
  const docs = await db.document.findMany({ where: { projectId }, select: { code: true } });
  const max = docs.reduce((m, d) => Math.max(m, Number(/^DOC-(\d+)$/.exec(d.code)?.[1] ?? 0)), 0);
  return `DOC-${String(max + 1).padStart(3, "0")}`;
}

/**
 * Cria um registro que usa o próximo código de documento, tentando de novo se duas
 * pessoas criarem documentos no mesmo projeto ao mesmo tempo (código único por projeto).
 */
export async function withUniqueCode<T>(projectId: string, create: (code: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await create(await nextDocumentCode(projectId));
    } catch (e) {
      const isConflict = (e as { code?: string }).code === "P2002";
      if (!isConflict || attempt >= 4) throw e;
    }
  }
}

/** Tags em minúsculas, sem espaços extras nem repetidas; null se vazio. */
export function normalizeTags(tags?: string | null) {
  const list = (tags ?? "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  return list.length ? Array.from(new Set(list)).join(",") : null;
}

export async function getLatestVersion(documentId: string) {
  return db.documentVersion.findFirst({
    where: { documentId },
    orderBy: [{ major: "desc" }, { minor: "desc" }],
  });
}

export function bumpVersion(latest: { major: number; minor: number } | null, bump: "major" | "minor") {
  if (!latest) return { major: 1, minor: 0 };
  return bump === "major" ? { major: latest.major + 1, minor: 0 } : { major: latest.major, minor: latest.minor + 1 };
}

/** Bloqueio de edição ainda válido? (expira após LOCK_TIMEOUT_MS sem renovação) */
export function isLockActive(lockedAt: Date | null) {
  return !!lockedAt && Date.now() - lockedAt.getTime() < LOCK_TIMEOUT_MS;
}
