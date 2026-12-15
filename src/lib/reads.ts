import "server-only";
import { db } from "./db";

/** Guarda a versão que a pessoa acabou de ver (base do aviso "o que mudou desde a sua última leitura"). */
export async function markDocumentRead(userId: string, documentId: string, versionId: string) {
  await db.documentRead
    .upsert({
      where: { userId_documentId: { userId, documentId } },
      create: { userId, documentId, versionId },
      update: { versionId, readAt: new Date() },
    })
    .catch(() => {});
}
