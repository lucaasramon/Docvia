"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { traceParagraph } from "@/lib/paragraph-history";
import { versionLabel } from "@/lib/utils";
import type { ActionResult } from "./types";
import { visibleProjects } from "@/lib/permissions";

export type ParagraphHistoryEntry = {
  versionId: string;
  version: string;
  date: string;
  author: string;
  changeSummary: string;
  /** Texto do parágrafo nesta versão; null = o parágrafo ainda não existia. */
  text: string | null;
  kind: "created" | "changed";
};

/**
 * "Por que está escrito assim?": acompanha um parágrafo por todas as versões do documento
 * e devolve quando ele surgiu e cada vez que mudou, com autor e motivo informado na publicação.
 */
export async function getParagraphHistory(input: { documentId: string; text: string }): Promise<ActionResult<ParagraphHistoryEntry[]>> {
  const user = await requireUser();
  const parsed = z.object({ documentId: z.string().min(1), text: z.string().trim().min(1).max(20_000) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Parágrafo inválido." };
  const doc = await db.document.findFirst({ where: { id: parsed.data.documentId, deletedAt: null, project: visibleProjects(user) }, select: { id: true } });
  if (!doc) return { ok: false, error: "Documento não encontrado." };

  const versions = await db.documentVersion.findMany({
    where: { documentId: doc.id, contentHtml: { not: null } },
    orderBy: [{ major: "asc" }, { minor: "asc" }],
    select: { id: true, major: true, minor: true, changeSummary: true, createdAt: true, contentHtml: true, createdBy: { select: { name: true } } },
  });

  const found = traceParagraph(versions, parsed.data.text);

  const entries: ParagraphHistoryEntry[] = [];
  for (let i = 0; i < versions.length; i++) {
    const text = found[i];
    if (!text) continue;
    const prev = i > 0 ? found[i - 1] : null;
    if (prev === text) continue; // não mudou nesta versão
    const v = versions[i];
    entries.push({
      versionId: v.id,
      version: versionLabel(v),
      date: v.createdAt.toISOString(),
      author: v.createdBy.name,
      changeSummary: v.changeSummary,
      text,
      kind: prev === null ? "created" : "changed",
    });
  }
  return { ok: true, data: entries };
}
