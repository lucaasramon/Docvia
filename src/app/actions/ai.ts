"use server";

import { revalidatePath } from "next/cache";
import { diffLines } from "diff";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { sanitizeDocumentHtml, htmlToText } from "@/lib/html";
import { assertAiAvailable, generateStructured, stripCodeFences, toAiError, WRITING_RULES } from "@/lib/ai";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/constants";
import type { ActionResult } from "./types";
import type { InlineComment } from "./documents";

async function loadEditableDoc(documentId: string) {
  const user = await requireUser();
  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: { organizationId: user.organizationId } }, include: { project: true } });
  if (!doc) throw new Error("Documento não encontrado.");
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) throw new Error("Você não pode editar este documento.");
  return { user, doc };
}

function fail(e: unknown): { ok: false; error: string } {
  return { ok: false, error: e instanceof Error && !(e as { status?: number }).status ? e.message : toAiError(e).message };
}

/** Limpa o HTML gerado pela IA antes de mostrar na prévia (mesmas regras do editor). */
export async function sanitizeAiHtml(html: string): Promise<string> {
  await requireUser();
  return sanitizeDocumentHtml(stripCodeFences(html.slice(0, 400_000)));
}

// ---------------------------------------------------------------------------
// Resumo da alteração ao publicar
// ---------------------------------------------------------------------------
const summarySchema = z.object({
  summary: z.string().describe("Resumo do que mudou, em uma ou duas frases, no infinitivo ou substantivado (ex.: 'Inclusão dos requisitos de pagamento e ajuste do escopo')."),
  bump: z.enum(["minor", "major"]).describe("minor para ajustes e complementos; major para mudanças que alteram escopo, decisões ou requisitos de forma significativa."),
  reason: z.string().describe("Uma frase explicando a escolha entre minor e major."),
});

export async function suggestChangeSummary(input: {
  documentId: string;
  baseVersionId: string;
  html: string;
}): Promise<ActionResult<z.infer<typeof summarySchema>>> {
  try {
    const { user, doc } = await loadEditableDoc(input.documentId);
    const base = await db.documentVersion.findFirst({ where: { id: input.baseVersionId, documentId: doc.id } });
    if (!base) return { ok: false, error: "Versão base não encontrada." };
    const before = base.contentText ?? "";
    const after = htmlToText(sanitizeDocumentHtml(input.html));
    if (before.trim() === after.trim()) return { ok: false, error: "Ainda não há alterações no texto para resumir." };

    // Diferença linha a linha (só o que mudou), com limite de tamanho.
    const diff = diffLines(before, after)
      .filter((p) => p.added || p.removed)
      .map((p) => p.value.split("\n").filter(Boolean).map((l) => `${p.added ? "+" : "-"} ${l}`).join("\n"))
      .join("\n")
      .slice(0, 60_000);

    await assertAiAvailable(user);
    const result = await generateStructured({
      system: WRITING_RULES,
      schema: summarySchema,
      effort: "low",
      prompt: `Documento: ${doc.code} — ${doc.title}\nVersão atual: v${base.major}.${base.minor}\n\nAlterações (linhas com + foram adicionadas, com - foram removidas):\n<documento>\n${diff}\n</documento>\n\nEscreva o resumo da alteração para o histórico de versões e sugira o tipo de versão.`,
    });
    return { ok: true, data: { ...result, summary: result.summary.slice(0, 500) } };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// "O que mudou desde a sua última leitura": resumo das mudanças entre duas versões
// ---------------------------------------------------------------------------
const changesSchema = z.object({
  resumo: z.string().describe("Uma frase dizendo, no geral, o que mudou."),
  pontos: z.array(z.string()).max(6).describe("De 1 a 6 mudanças concretas, das mais importantes para as menos importantes, cada uma em uma frase curta."),
});

export async function summarizeChangesSince(input: { documentId: string; fromVersionId: string }): Promise<ActionResult<z.infer<typeof changesSchema>>> {
  try {
    const user = await requireUser();
    const doc = await db.document.findFirst({ where: { id: input.documentId, deletedAt: null, project: { organizationId: user.organizationId } } });
    if (!doc) return { ok: false, error: "Documento não encontrado." };
    const [from, to] = await Promise.all([
      db.documentVersion.findFirst({ where: { id: input.fromVersionId, documentId: doc.id } }),
      db.documentVersion.findFirst({ where: { documentId: doc.id }, orderBy: [{ major: "desc" }, { minor: "desc" }] }),
    ]);
    if (!from || !to) return { ok: false, error: "Versão não encontrada." };
    const diff = diffLines(from.contentText ?? "", to.contentText ?? "")
      .filter((p) => p.added || p.removed)
      .map((p) => p.value.split("\n").filter(Boolean).map((l) => `${p.added ? "+" : "-"} ${l}`).join("\n"))
      .join("\n")
      .slice(0, 60_000);
    if (!diff.trim()) return { ok: false, error: "O texto não mudou entre essas versões." };
    await assertAiAvailable(user);
    const result = await generateStructured({
      system: WRITING_RULES,
      schema: changesSchema,
      effort: "low",
      prompt: `Documento: ${doc.code} — ${doc.title}. Uma pessoa leu a v${from.major}.${from.minor} e agora o documento está na v${to.major}.${to.minor}.
Explique para ela, de forma direta, o que mudou de importante (o conteúdo, não a formatação).

Diferenças (linhas com + entraram, com - saíram):
<documento>
${diff}
</documento>`,
    });
    return { ok: true, data: { resumo: result.resumo, pontos: result.pontos.slice(0, 6) } };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Revisão automática: a IA aponta problemas em trechos específicos
// ---------------------------------------------------------------------------
const reviewSchema = z.object({
  suggestions: z
    .array(
      z.object({
        quote: z.string().describe("Cópia EXATA de um trecho curto do documento (5 a 25 palavras, sem quebras de linha) ao qual a sugestão se refere."),
        kind: z.enum(["clareza", "ortografia", "lacuna", "inconsistencia", "ambiguidade", "estrutura"]),
        comment: z.string().describe("Sugestão objetiva em uma a três frases: o problema e como resolver."),
      }),
    )
    .describe("No máximo 12 sugestões, das mais importantes para as menos importantes."),
  overview: z.string().describe("Avaliação geral do documento em até três frases."),
});

export type AiReviewSuggestion = z.infer<typeof reviewSchema>["suggestions"][number];

export async function reviewDocumentWithAi(input: { documentId: string; html: string }): Promise<ActionResult<z.infer<typeof reviewSchema>>> {
  try {
    const { user, doc } = await loadEditableDoc(input.documentId);
    const text = htmlToText(sanitizeDocumentHtml(input.html));
    if (text.length < 40) return { ok: false, error: "O documento ainda tem pouco texto para revisar." };
    await assertAiAvailable(user);
    const category = DOCUMENT_CATEGORIES[doc.category as DocumentCategory] ?? doc.category;
    const result = await generateStructured({
      system: `${WRITING_RULES}\nVocê está revisando um documento como um revisor técnico experiente e cuidadoso.`,
      schema: reviewSchema,
      effort: "high",
      prompt: `Revise o documento abaixo (${doc.code} — ${doc.title}, categoria: ${category}, projeto: ${doc.project.name}).
Aponte problemas concretos: trechos confusos ou ambíguos, erros de português, informações que faltam para um documento desta categoria, contradições, requisitos não verificáveis e problemas de estrutura.
Não comente o que está bom. Cada sugestão precisa citar um trecho copiado exatamente do texto, para ser marcado no documento.

<documento>
${text.slice(0, 200_000)}
</documento>`,
    });
    return { ok: true, data: { overview: result.overview, suggestions: result.suggestions.slice(0, 12) } };
  } catch (e) {
    return fail(e);
  }
}

/** Grava as sugestões da IA como comentários ancorados (o editor marca os trechos). */
export async function addAiReviewComments(input: {
  documentId: string;
  versionId: string;
  items: { quote: string; body: string; suggestion?: string; suggestionMode?: "replace" | "insert_after" }[];
  /** Registro na auditoria (revisão da IA ou análise de arquivo). */
  source?: { action: "AI_REVIEW" | "AI_FILE_ANALYSIS"; fileName?: string };
}): Promise<ActionResult<InlineComment[]>> {
  try {
    const { user, doc } = await loadEditableDoc(input.documentId);
    const version = await db.documentVersion.findFirst({ where: { id: input.versionId, documentId: doc.id }, select: { id: true } });
    if (!version) return { ok: false, error: "Versão não encontrada." };
    const items = z
      .array(
        z.object({
          quote: z.string().trim().min(1).max(500),
          body: z.string().trim().min(1).max(4000),
          suggestion: z.string().trim().max(6000).optional(),
          suggestionMode: z.enum(["replace", "insert_after"]).optional(),
        }),
      )
      .max(30)
      .parse(input.items);
    const created = await db.$transaction(
      items.map((i) =>
        db.comment.create({
          data: {
            documentId: doc.id,
            versionId: version.id,
            authorId: user.id,
            body: i.body,
            quote: i.quote,
            aiGenerated: true,
            suggestion: i.suggestion || null,
            suggestionMode: i.suggestion ? (i.suggestionMode ?? "replace") : null,
          },
        }),
      ),
    );
    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: input.source?.action ?? "AI_REVIEW",
      entityType: "DOCUMENT",
      entityId: doc.id,
      details: { title: doc.title, suggestions: created.length, ...(input.source?.fileName ? { file: input.source.fileName } : {}) },
    });
    revalidatePath(`/documents/${doc.id}`);
    return {
      ok: true,
      data: created.map((c) => ({
        id: c.id,
        body: c.body,
        quote: c.quote,
        resolved: false,
        aiGenerated: true,
        suggestion: c.suggestion,
        suggestionMode: c.suggestionMode as "replace" | "insert_after" | null,
        createdAt: c.createdAt.toISOString(),
        author: user.name,
        replies: [],
      })),
    };
  } catch (e) {
    return fail(e);
  }
}
