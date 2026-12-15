"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { AiThinking } from "../ai-thinking";
import { Check, CheckCircle2, Circle, CornerDownLeft, Loader2, MessageSquare, MessageSquarePlus, MousePointerClick, Sparkles, Trash2, TextSelect } from "lucide-react";
import { toast } from "sonner";
import { addInlineComment, deleteComment, toggleCommentResolved, type InlineComment } from "@/app/actions/documents";
import { addAiReviewComments, reviewDocumentWithAi } from "@/app/actions/ai";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Textarea } from "../ui/form";
import { AiBadge, CommentReplies } from "../document/comment-replies";
import { applyTextChange } from "./apply-change";
import { commentIdsInDocument, findCommentRange, findTextRange, getPendingCommentRange } from "./comment-mark";

/** Trecho selecionado aguardando o texto do comentário. `id` muda a cada nova seleção. */
export type CommentDraft = { id: number; quote: string };

export type PanelComment = InlineComment & { authorId: string };

type Props = {
  editor: Editor;
  documentId: string;
  versionId: string;
  currentUserId: string;
  canModerate: boolean;
  aiEnabled: boolean;
  comments: PanelComment[];
  onCommentsChange: (update: (comments: PanelComment[]) => PanelComment[]) => void;
  draft: CommentDraft | null;
  onDraftDone: () => void;
  activeId: string | null;
  onActivate: (id: string | null) => void;
};

type Filter = "open" | "all" | "ai";

/** Painel lateral do editor: novo comentário sobre o trecho selecionado, revisão por IA e lista de conversas. */
export function CommentsPanel({ editor, documentId, versionId, currentUserId, canModerate, aiEnabled, comments, onCommentsChange, draft, onDraftDone, activeId, onActivate }: Props) {
  const [filter, setFilter] = useState<Filter>("open");
  const [sending, startSending] = useTransition();
  const [reviewing, startReviewing] = useTransition();
  const [overview, setOverview] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const listRef = useRef<HTMLUListElement>(null);
  // Ids dos comentários que ainda têm trecho marcado no texto (atualiza a cada edição).
  const anchoredIds = useEditorState({ editor, selector: ({ editor: e }) => commentIdsInDocument(e).join(" ") }) ?? "";

  // Cursor dentro de um trecho comentado: rola o painel até o comentário.
  useEffect(() => {
    if (!activeId) return;
    listRef.current?.querySelector(`[data-card-id="${CSS.escape(activeId)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  const open = comments.filter((c) => !c.resolved);
  const aiCount = open.filter((c) => c.aiGenerated).length;
  const visible = filter === "all" ? comments : filter === "ai" ? open.filter((c) => c.aiGenerated) : open;

  function submit(body: string) {
    const range = getPendingCommentRange(editor);
    if (!draft || !range) return;
    startSending(async () => {
      const r = await addInlineComment({ documentId, versionId, body, quote: draft.quote });
      if (!r.ok || !r.data) return void toast.error(r.ok ? "Não foi possível comentar." : r.error);
      const created = r.data;
      // Usa a posição atual do destaque provisório (o texto pode ter mudado enquanto a pessoa escrevia).
      editor.chain().setComment(created.id, getPendingCommentRange(editor) ?? range).setPendingComment(null).run();
      onCommentsChange((list) => [{ ...created, authorId: currentUserId }, ...list]);
      onActivate(created.id);
      onDraftDone();
      toast.success("Comentário adicionado ao trecho.");
    });
  }

  function cancel() {
    editor.commands.setPendingComment(null);
    onDraftDone();
  }

  /** Aplica no texto a sugestão de um comentário (ex.: vinda de uma reunião) e marca como resolvido. */
  function applySuggestion(c: InlineComment) {
    const range = findCommentRange(editor, c.id);
    if (!range || !c.suggestion) return void toast.error("Não encontramos mais o trecho no texto. Aplique a sugestão à mão.");
    applyTextChange(editor, range, c.suggestionMode === "insert_after" ? "insert_after" : "replace", c.suggestion);
    startTransition(async () => {
      if (!c.resolved) {
        const r = await toggleCommentResolved(c.id);
        if (!r.ok) return void toast.error(r.error);
      }
      onCommentsChange((list) => list.map((x) => (x.id === c.id ? { ...x, resolved: true } : x)));
      toast.success("Sugestão aplicada no texto. Publique a nova versão para valer.");
    });
  }

  function goTo(c: InlineComment) {
    onActivate(c.id);
    const range = findCommentRange(editor, c.id);
    if (!range) return;
    editor.chain().focus().setTextSelection(range).scrollIntoView().run();
  }

  /** IA lê o documento, aponta problemas e cada sugestão vira um comentário marcado no trecho. */
  function runAiReview() {
    startReviewing(async () => {
      const r = await reviewDocumentWithAi({ documentId, html: editor.getHTML() });
      if (!r.ok || !r.data) return void toast.error(r.ok ? "A IA não devolveu sugestões." : r.error);
      const located = r.data.suggestions
        .map((s) => ({ s, range: findTextRange(editor, s.quote) }))
        .filter((x): x is { s: typeof x.s; range: { from: number; to: number } } => !!x.range);
      setOverview(r.data.overview);
      if (!located.length) {
        toast.info(r.data.suggestions.length ? "A IA fez sugestões, mas não conseguimos localizar os trechos no texto." : "A IA não encontrou problemas relevantes.");
        return;
      }
      const KIND: Record<string, string> = {
        clareza: "Clareza",
        ortografia: "Português",
        lacuna: "Falta informação",
        inconsistencia: "Inconsistência",
        ambiguidade: "Ambiguidade",
        estrutura: "Estrutura",
      };
      const saved = await addAiReviewComments({
        documentId,
        versionId,
        items: located.map(({ s, range }) => ({
          quote: editor.state.doc.textBetween(range.from, range.to, " "),
          body: `${KIND[s.kind] ?? s.kind}: ${s.comment}`,
        })),
      });
      if (!saved.ok || !saved.data) return void toast.error(saved.ok ? "Não foi possível salvar as sugestões." : saved.error);
      const createdList = saved.data;
      let chain = editor.chain();
      // Recalcula a posição agora: a pessoa pode ter digitado enquanto a IA lia o documento.
      createdList.forEach((c, i) => {
        const range = (c.quote && findTextRange(editor, c.quote)) || located[i].range;
        chain = chain.setComment(c.id, range);
      });
      chain.run();
      onCommentsChange((list) => [...createdList.map((c) => ({ ...c, authorId: currentUserId })), ...list]);
      setFilter("ai");
      toast.success(`A IA deixou ${createdList.length} sugestão(ões) marcadas no texto.`);
    });
  }

  return (
    <aside className="flex max-h-full flex-col overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
      <div className="space-y-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900">Comentários</h2>
          <span className="rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-600">{open.length} em aberto</span>
        </div>
        {aiEnabled && (
          <Button size="sm" variant="secondary" className="w-full justify-center text-violet-700 ring-violet-200 hover:bg-violet-50" onClick={runAiReview} disabled={reviewing}>
            {reviewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {reviewing ? "A IA está revisando..." : "Revisar documento com IA"}
          </Button>
        )}
        {reviewing && (
          <AiThinking
            className="rounded-md bg-violet-50 px-3 py-2.5 ring-1 ring-violet-200"
            messages={["Lendo o documento", "Procurando trechos confusos e lacunas", "Conferindo erros e contradições", "Preparando as sugestões"]}
          />
        )}
        {comments.length > 0 && (
          <div className="flex gap-1 text-xs" role="tablist">
            {([
              ["open", `Em aberto (${open.length})`],
              ["ai", `Da IA (${aiCount})`],
              ["all", `Todos (${comments.length})`],
            ] as [Filter, string][])
              .filter(([f]) => f !== "ai" || aiCount > 0)
              .map(([f, label]) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn("rounded-md px-2 py-1", filter === f ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")}
                >
                  {label}
                </button>
              ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {overview && (
          <div className="m-3 rounded-lg bg-violet-50 p-3 text-xs text-violet-900 ring-1 ring-violet-200">
            <p className="mb-1 flex items-center gap-1 font-semibold"><Sparkles className="h-3.5 w-3.5" /> Avaliação geral da IA</p>
            <p>{overview}</p>
            <button type="button" onClick={() => setOverview(null)} className="mt-1 text-violet-700 hover:underline">Ocultar</button>
          </div>
        )}

        {draft && <Composer key={draft.id} quote={draft.quote} sending={sending} onSubmit={submit} onCancel={cancel} />}

        {comments.length === 0 && !draft ? (
          <HowTo aiEnabled={aiEnabled} />
        ) : (
          <>
            {visible.length === 0 && <p className="px-4 py-6 text-center text-xs text-slate-400">Nenhum comentário aqui.</p>}
            <ul ref={listRef} className="space-y-2 p-3">
              {visible.map((c) => {
                const anchored = anchoredIds.split(" ").includes(c.id);
                const canDelete = c.authorId === currentUserId || canModerate;
                return (
                  <li
                    key={c.id}
                    data-card-id={c.id}
                    onClick={() => goTo(c)}
                    className={cn(
                      "cursor-pointer rounded-lg p-3 ring-1 transition",
                      activeId === c.id ? "bg-amber-50 ring-2 ring-amber-400" : "bg-white ring-slate-200 hover:ring-slate-300",
                      c.resolved && "opacity-60",
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <Avatar name={c.author} className="h-6 w-6 text-[10px]" />
                      <p className="min-w-0 flex-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-800">{c.author}</span> {c.aiGenerated && <AiBadge />}
                        <br />
                        <span title={formatDateTime(c.createdAt)}>{timeAgo(c.createdAt)}</span>
                      </p>
                      <button
                        type="button"
                        title={c.resolved ? "Reabrir" : "Marcar como resolvido"}
                        onClick={(e) => {
                          e.stopPropagation();
                          startTransition(async () => {
                            const r = await toggleCommentResolved(c.id);
                            if (!r.ok) return void toast.error(r.error);
                            onCommentsChange((list) => list.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)));
                          });
                        }}
                        className="flex items-center gap-1 rounded-md px-1 text-[11px] text-slate-400 hover:bg-emerald-50 hover:text-emerald-700"
                      >
                        {c.resolved ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4" />}
                        {c.resolved ? "Resolvido" : "Resolver"}
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          title="Excluir comentário"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!confirm("Excluir este comentário e as respostas?")) return;
                            startTransition(async () => {
                              const r = await deleteComment(c.id);
                              if (!r.ok) return void toast.error(r.error);
                              editor.commands.unsetComment(c.id);
                              onCommentsChange((list) => list.filter((x) => x.id !== c.id));
                            });
                          }}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {c.quote && <Quote text={c.quote} muted={!anchored} className="mt-2" />}
                    {c.quote && !anchored && <p className="mt-1 text-[11px] text-slate-400">Este trecho não está mais no texto.</p>}
                    <p className="mt-2 text-sm whitespace-pre-wrap text-slate-700">{c.body}</p>
                    {c.suggestion && (
                      <div className="mt-2 rounded-md bg-emerald-50 p-2 ring-1 ring-emerald-200">
                        <p className="text-[11px] font-semibold text-emerald-800">
                          {c.suggestionMode === "insert_after" ? "Texto sugerido para acrescentar depois do parágrafo:" : "Texto sugerido no lugar do trecho:"}
                        </p>
                        <p className="mt-0.5 text-sm whitespace-pre-wrap text-emerald-950">{c.suggestion}</p>
                        {!c.resolved && (
                          <div className="mt-2 flex gap-2">
                            <Button
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                applySuggestion(c);
                              }}
                              disabled={!anchored || !editor.isEditable}
                              title={anchored ? "Troca o texto no documento (você ainda revisa antes de publicar)" : "O trecho não está mais no texto"}
                            >
                              <Check className="h-3.5 w-3.5" /> Aplicar sugestão
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={(e) => {
                                e.stopPropagation();
                                startTransition(async () => {
                                  const r = await toggleCommentResolved(c.id);
                                  if (!r.ok) return void toast.error(r.error);
                                  onCommentsChange((list) => list.map((x) => (x.id === c.id ? { ...x, resolved: true } : x)));
                                  toast.success("Sugestão recusada.");
                                });
                              }}
                            >
                              Recusar
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                    <CommentReplies
                      commentId={c.id}
                      replies={c.replies}
                      onReplied={(reply) => onCommentsChange((list) => list.map((x) => (x.id === c.id ? { ...x, resolved: false, replies: [...x.replies, reply] } : x)))}
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <p className="border-t border-slate-100 px-4 py-2 text-[11px] leading-4 text-slate-500">
        Os comentários ficam salvos na hora. A marcação amarela no texto é gravada no documento ao publicar a nova versão.
      </p>
    </aside>
  );
}

function Quote({ text, muted, className }: { text: string; muted?: boolean; className?: string }) {
  return (
    <blockquote
      className={cn(
        "line-clamp-3 border-l-4 py-0.5 pl-2 text-xs italic",
        muted ? "border-slate-200 text-slate-400 line-through" : "border-amber-400 text-slate-600",
        className,
      )}
    >
      “{text}”
    </blockquote>
  );
}

function Composer({ quote, sending, onSubmit, onCancel }: { quote: string; sending: boolean; onSubmit: (body: string) => void; onCancel: () => void }) {
  const [body, setBody] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (body.trim()) onSubmit(body);
      }}
      className="space-y-2 border-b border-amber-200 bg-amber-50/60 p-4"
    >
      <p className="text-xs font-medium text-amber-900">Novo comentário sobre o trecho:</p>
      <Quote text={quote} />
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Escreva o comentário ou a sugestão... (use @Nome para avisar alguém)"
        rows={3}
        autoFocus
        required
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (body.trim()) onSubmit(body);
          }
          if (e.key === "Escape") onCancel();
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[11px] text-slate-500">
          Ctrl+<CornerDownLeft className="h-3 w-3" /> envia · Esc cancela
        </span>
        <span className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={onCancel}>Cancelar</Button>
          <Button size="sm" type="submit" disabled={sending || !body.trim()}>
            {sending ? "Enviando..." : "Comentar"}
          </Button>
        </span>
      </div>
    </form>
  );
}

function HowTo({ aiEnabled }: { aiEnabled: boolean }) {
  const steps = [
    { icon: <TextSelect className="h-4 w-4" />, text: "Selecione com o mouse o trecho do texto que quer comentar." },
    { icon: <MessageSquarePlus className="h-4 w-4" />, text: "Clique no botão “Comentar” que aparece sobre o texto (ou use Ctrl+Alt+M)." },
    { icon: <MousePointerClick className="h-4 w-4" />, text: "Escreva e envie. O trecho fica marcado em amarelo; clique nele para ver o comentário." },
  ];
  return (
    <div className="p-4">
      <p className="text-sm font-medium text-slate-800">Comente um trecho específico</p>
      <ol className="mt-3 space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm text-slate-600">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">{s.icon}</span>
            <span className="pt-1">{s.text}</span>
          </li>
        ))}
      </ol>
      {aiEnabled && (
        <p className="mt-4 rounded-md bg-violet-50 p-2.5 text-xs text-violet-800">
          Dica: “Revisar documento com IA” aponta trechos confusos, erros e informações que faltam, já marcados no texto.
        </p>
      )}
    </div>
  );
}
