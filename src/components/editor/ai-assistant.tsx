"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { DOMSerializer } from "@tiptap/pm/model";
import { AiStillWriting, AiThinking } from "../ai-thinking";
import { ArrowDownToLine, Check, RefreshCw, Replace, Sparkles, Square, Wand2, X } from "lucide-react";
import { sanitizeAiHtml } from "@/app/actions/ai";
import { AI_ACTIONS, AI_STREAM_ERROR_MARK, type AiActionId } from "@/lib/ai-actions";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Textarea } from "../ui/form";

/** Pedido em andamento: ação + (opcional) instrução e o trecho selecionado no momento do pedido. */
export type AiRequest = {
  id: number;
  action: AiActionId;
  instruction?: string;
  range: { from: number; to: number };
  selectionHtml?: string;
};

/** HTML do trecho selecionado no editor (mantém a formatação para a IA). */
export function selectionToHtml(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  if (empty) return "";
  const fragment = editor.state.doc.slice(from, to).content;
  const div = document.createElement("div");
  div.appendChild(DOMSerializer.fromSchema(editor.schema).serializeFragment(fragment));
  return div.innerHTML;
}

const stripTags = (html: string) => html.replace(/<\/(p|h[1-6]|li|tr|blockquote)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/```(html)?/g, "");

/**
 * Painel que roda o pedido na IA, mostra a resposta chegando e deixa a pessoa decidir:
 * substituir o trecho, inserir abaixo, tentar de novo ou descartar. Nada muda no documento sem confirmação.
 */
export function AiResultPanel({ editor, documentId, request, onClose, onRetry }: { editor: Editor; documentId: string; request: AiRequest; onClose: () => void; onRetry: () => void }) {
  const spec = AI_ACTIONS[request.action];
  const [raw, setRaw] = useState("");
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const isInsert = spec.group === "insert";

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    // Trava a edição enquanto a IA trabalha, para as posições do texto não mudarem.
    editor.setEditable(false);
    (async () => {
      try {
        const res = await fetch("/api/ai/assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            documentId,
            action: request.action,
            instruction: request.instruction,
            selection: request.selectionHtml || undefined,
            documentText: editor.getText({ blockSeparator: "\n" }),
          }),
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error ?? "Não foi possível usar a IA agora.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          setRaw(text);
        }
        const markAt = text.indexOf(AI_STREAM_ERROR_MARK);
        if (markAt >= 0) {
          setError(text.slice(markAt + AI_STREAM_ERROR_MARK.length));
          text = text.slice(0, markAt);
        }
        if (text.trim()) setHtml(await sanitizeAiHtml(text));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        // Em desenvolvimento o React monta o painel duas vezes: o pedido cancelado da primeira
        // montagem não pode desligar o "carregando" do pedido que ainda está em andamento.
        if (abortRef.current === controller) setRunning(false);
      }
    })();
    return () => {
      controller.abort();
      editor.setEditable(true);
    };
  }, [editor, documentId, request]);

  function apply(mode: "replace" | "below" | "cursor" | "document") {
    if (!html) return;
    editor.setEditable(true);
    const chain = editor.chain().focus();
    if (mode === "document") chain.setContent(html).run();
    else if (mode === "replace") chain.insertContentAt(request.range, html).run();
    else if (mode === "cursor") chain.insertContentAt(request.range.from, html).run();
    else {
      // Logo depois do bloco onde a seleção termina.
      const $to = editor.state.doc.resolve(Math.min(request.range.to, editor.state.doc.content.size));
      const after = $to.depth > 0 ? $to.after(1) : editor.state.doc.content.size;
      chain.insertContentAt(after, html).run();
    }
    onClose();
  }

  const docIsEmpty = editor.state.doc.textContent.trim().length < 80;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-4">
      <div className="flex max-h-[70vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-violet-200">
        <div className="flex items-center gap-2 border-b border-violet-100 bg-violet-50 px-4 py-2.5">
          <Sparkles className="h-4 w-4 text-violet-600" />
          <p className="text-sm font-semibold text-violet-900">{spec.label}</p>
          {request.instruction && <p className="truncate text-xs text-violet-700">— “{request.instruction}”</p>}
          <button type="button" onClick={onClose} className="ml-auto text-violet-400 hover:text-violet-700" title="Fechar">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-24 flex-1 overflow-y-auto px-5 py-4">
          {running && !raw && (
            <AiThinking
              skeleton
              messages={
                request.action === "draft"
                  ? ["Planejando o documento", "Montando as seções", "Escrevendo o rascunho"]
                  : ["Lendo o texto", "Pensando na melhor forma", "Escrevendo"]
              }
            />
          )}
          {html ? (
            <div className="doc-content text-sm" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            raw && <p className="text-sm whitespace-pre-wrap text-slate-700">{stripTags(raw)}</p>
          )}
          {running && raw && <AiStillWriting />}
          {error && <p className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
          <p className="mr-auto text-[11px] text-slate-500">A IA pode errar. Confira antes de usar; nada muda no documento até você escolher.</p>
          {running ? (
            <Button size="sm" variant="secondary" onClick={() => abortRef.current?.abort()}>
              <Square className="h-3.5 w-3.5" /> Parar
            </Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={onRetry}>
                <RefreshCw className="h-3.5 w-3.5" /> Tentar de novo
              </Button>
              <Button size="sm" variant="secondary" onClick={onClose}>Descartar</Button>
              {isInsert ? (
                <>
                  {request.action === "draft" && docIsEmpty ? (
                    <Button size="sm" onClick={() => apply("document")} disabled={!html}>
                      <Check className="h-3.5 w-3.5" /> Usar como documento
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => apply("cursor")} disabled={!html}>
                      <ArrowDownToLine className="h-3.5 w-3.5" /> Inserir no documento
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Button size="sm" variant="secondary" onClick={() => apply("below")} disabled={!html}>
                    <ArrowDownToLine className="h-3.5 w-3.5" /> Inserir abaixo
                  </Button>
                  <Button size="sm" onClick={() => apply("replace")} disabled={!html}>
                    <Replace className="h-3.5 w-3.5" /> Substituir trecho
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Lista de ações para o trecho selecionado (aparece no balão sobre a seleção). */
export function AiSelectionMenu({ onPick }: { onPick: (action: AiActionId) => void }) {
  const actions = (Object.keys(AI_ACTIONS) as AiActionId[]).filter((id) => AI_ACTIONS[id].group === "selection");
  return (
    <div
      className="absolute top-full left-0 z-50 mt-1 flex max-h-[min(22rem,55vh)] w-72 flex-col overflow-hidden rounded-lg bg-white text-left whitespace-normal shadow-xl ring-1 ring-slate-200"
      role="menu"
    >
      <p className="flex shrink-0 items-center gap-1.5 border-b border-slate-100 px-3 py-2 text-xs font-medium text-violet-700">
        <Sparkles className="h-3.5 w-3.5" /> O que a IA deve fazer com o trecho?
      </p>
      <div className="overflow-y-auto p-1">
        {actions.map((id) => (
          <button
            key={id}
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(id)}
            title={AI_ACTIONS[id].hint}
            className="block w-full rounded-md px-3 py-1.5 text-left hover:bg-violet-50"
          >
            <span className="block text-sm leading-5 text-slate-800">{AI_ACTIONS[id].label}</span>
            <span className="block truncate text-[11px] leading-4 text-slate-500">{AI_ACTIONS[id].hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const WRITE_EXAMPLES = [
  "Uma seção de riscos com probabilidade, impacto e mitigação em tabela",
  "Critérios de aceite para os requisitos acima",
  "Um parágrafo de introdução explicando o objetivo do documento",
  "Glossário com os termos técnicos usados no documento",
];

const DRAFT_EXAMPLES = [
  "Documento de requisitos do portal de matrículas: aluno se inscreve online, paga por boleto ou PIX e recebe confirmação por e-mail",
  "Ata da reunião de kickoff de 05/12 com a equipe de TI e o financeiro; definimos prazo de 60 dias e responsáveis",
  "Manual do usuário da tela de emissão de certificados",
];

/** Diálogo para pedir conteúdo novo (no cursor) ou o rascunho do documento inteiro. */
export function AiWriteDialog({
  open,
  mode,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "write" | "draft" | "custom";
  onClose: () => void;
  onSubmit: (instruction: string) => void;
}) {
  const [text, setText] = useState("");
  const examples = mode === "draft" ? DRAFT_EXAMPLES : mode === "write" ? WRITE_EXAMPLES : [];
  const title = mode === "draft" ? "Gerar rascunho com IA" : mode === "write" ? "Escrever com IA" : "O que a IA deve fazer com o trecho?";
  const description =
    mode === "draft"
      ? "Descreva o documento com suas palavras. A IA monta a estrutura e o texto; você revisa e ajusta."
      : mode === "write"
        ? "A IA escreve o conteúdo e insere onde está o cursor, combinando com o resto do documento."
        : "Ex.: “transforme em passos numerados”, “acrescente um exemplo”, “deixe mais curto e objetivo”.";

  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onSubmit(text.trim());
          setText("");
        }}
        className="space-y-3"
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={mode === "draft" ? 5 : 3}
          autoFocus
          placeholder={mode === "draft" ? "Sobre o que é o documento, quem vai usar, o que precisa conter..." : "Descreva o que você quer..."}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) {
              e.preventDefault();
              onSubmit(text.trim());
              setText("");
            }
          }}
        />
        {examples.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs text-slate-500">Exemplos (clique para usar):</p>
            <div className="flex flex-wrap gap-1.5">
              {examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setText(ex)}
                  className={cn("rounded-full bg-violet-50 px-2.5 py-1 text-left text-xs text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100")}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={!text.trim()}>
            <Wand2 className="h-4 w-4" /> Gerar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
