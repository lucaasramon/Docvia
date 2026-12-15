import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { AiError, assertAiAvailable, HTML_OUTPUT_RULES, streamText, WRITING_RULES } from "@/lib/ai";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/constants";
import { AI_ACTIONS, type AiActionId, type AiActionSpec } from "@/lib/ai-actions";

const bodySchema = z.object({
  documentId: z.string().min(1),
  action: z.enum(Object.keys(AI_ACTIONS) as [AiActionId, ...AiActionId[]]),
  instruction: z.string().trim().max(4000).optional(),
  /** HTML do trecho selecionado (ações sobre seleção). */
  selection: z.string().max(200_000).optional(),
  /** Texto atual do documento no editor (pode ter alterações ainda não publicadas). */
  documentText: z.string().max(400_000).optional(),
});

/**
 * Assistente de escrita do editor. Devolve o HTML gerado em streaming (text/plain).
 * Só quem pode editar o documento usa o assistente.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const { documentId, action, instruction, selection, documentText } = parsed.data;
  const spec: AiActionSpec = AI_ACTIONS[action];

  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: { organizationId: user.organizationId } }, include: { project: true } });
  if (!doc) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) return NextResponse.json({ error: "Você não pode editar este documento." }, { status: 403 });

  if (spec.needsSelection && !selection?.trim()) return NextResponse.json({ error: "Selecione um trecho do texto primeiro." }, { status: 400 });
  if (spec.needsInstruction && !instruction) return NextResponse.json({ error: "Descreva o que a IA deve fazer." }, { status: 400 });

  try {
    await assertAiAvailable(user);
  } catch (e) {
    const err = e as AiError;
    return NextResponse.json({ error: err.message }, { status: err.status });
  }

  const category = DOCUMENT_CATEGORIES[doc.category as DocumentCategory] ?? doc.category;
  const context = [
    `Projeto: ${doc.project.name}${doc.project.description ? ` — ${doc.project.description}` : ""}`,
    `Documento: ${doc.code} — ${doc.title} (categoria: ${category})`,
    doc.description ? `Descrição do documento: ${doc.description}` : "",
    documentText?.trim() ? `<documento>\n${documentText.slice(0, 120_000)}\n</documento>` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = [
    "Contexto do trabalho:",
    context,
    selection ? `\nTrecho selecionado pela pessoa (HTML):\n<trecho>\n${selection}\n</trecho>` : "",
    `\nTarefa: ${spec.prompt}`,
    instruction ? `\nPedido da pessoa: ${instruction}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const stream = streamText({
    system: `${WRITING_RULES}\n\n${HTML_OUTPUT_RULES}`,
    prompt,
    effort: spec.effort,
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
