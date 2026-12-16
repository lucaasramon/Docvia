import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { AiError, assertAiAvailable, streamText, WRITING_RULES } from "@/lib/ai";
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUS, type DocumentCategory } from "@/lib/constants";
import { visibleProjects } from "@/lib/permissions";

const bodySchema = z.object({
  projectId: z.string().min(1),
  /** Se informado, a pergunta é só sobre este documento. */
  documentId: z.string().optional(),
  question: z.string().trim().min(3, "Escreva a pergunta.").max(2000),
  /** Perguntas e respostas anteriores desta conversa (para perguntas de continuação). */
  history: z.array(z.object({ question: z.string().max(2000), answer: z.string().max(20_000) })).max(6).optional(),
});

/** Limite de texto enviado à IA por pergunta (~100 mil tokens), para conter custo. */
const MAX_CONTEXT_CHARS = 400_000;

/**
 * Perguntas sobre os documentos de um projeto (ou de um documento). Responde em streaming,
 * citando os códigos dos documentos usados. Qualquer pessoa que pode ver o projeto pode perguntar.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  const { projectId, documentId, question, history } = parsed.data;

  const project = await db.project.findFirst({ where: { id: projectId, ...visibleProjects(user) } });
  if (!project) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });

  try {
    await assertAiAvailable(user);
  } catch (e) {
    const err = e as AiError;
    return NextResponse.json({ error: err.message }, { status: err.status });
  }

  const docs = await db.document.findMany({
    where: { projectId, deletedAt: null, ...(documentId ? { id: documentId } : {}) },
    orderBy: { code: "asc" },
    include: {
      versions: {
        orderBy: [{ major: "desc" }, { minor: "desc" }],
        take: 1,
        select: { major: true, minor: true, contentText: true, fileName: true, createdAt: true },
      },
    },
  });
  if (!docs.length) return NextResponse.json({ error: "Não há documentos para consultar." }, { status: 404 });

  // Contexto estável (mesma ordem sempre) para aproveitar o cache de prompt entre perguntas.
  let used = 0;
  const parts: string[] = [];
  for (const d of docs) {
    const v = d.versions[0];
    const header = `### ${d.code} — ${d.title}\nCategoria: ${DOCUMENT_CATEGORIES[d.category as DocumentCategory] ?? d.category} · Status: ${
      DOCUMENT_STATUS[d.status as keyof typeof DOCUMENT_STATUS]?.label ?? d.status
    } · Versão: v${v?.major}.${v?.minor}`;
    const body = v?.contentText?.trim()
      ? v.contentText
      : v?.fileName
        ? `(arquivo anexado: ${v.fileName} — o conteúdo do arquivo não está disponível para a IA)`
        : "(sem conteúdo)";
    const remaining = MAX_CONTEXT_CHARS - used;
    if (remaining <= 500) {
      parts.push(`${header}\n(conteúdo omitido por limite de tamanho)`);
      continue;
    }
    const clipped = body.length > remaining ? `${body.slice(0, remaining)}\n(...conteúdo cortado por limite de tamanho)` : body;
    used += clipped.length;
    parts.push(`${header}\n${clipped}`);
  }
  const cachedContext = `Documentos do projeto ${project.code} — ${project.name}${project.description ? ` (${project.description})` : ""}:\n<documento>\n${parts.join("\n\n")}\n</documento>`;

  const conversation = (history ?? []).map((h) => `Pergunta anterior: ${h.question}\nSua resposta anterior: ${h.answer}`).join("\n\n");

  const stream = streamText({
    system: `${WRITING_RULES}
Você responde perguntas da equipe usando SOMENTE os documentos fornecidos.
Regras da resposta:
- Responda em texto simples (sem HTML e sem Markdown de títulos), em parágrafos curtos ou listas com "- ".
- Cite entre colchetes o código do documento de onde tirou cada informação, ex.: [DOC-003].
- Se a resposta não estiver nos documentos, diga claramente que não encontrou e sugira onde a informação deveria ser registrada.
- Aponte quando documentos diferentes se contradizem.`,
    cachedContext,
    effort: "medium",
    maxTokens: 16000,
    prompt: `${conversation ? `${conversation}\n\n` : ""}Pergunta: ${question}`,
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
