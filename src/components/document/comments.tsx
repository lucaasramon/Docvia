"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, CheckCircle2, Circle, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { addComment, toggleCommentResolved } from "@/app/actions/documents";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Textarea } from "../ui/form";
import { AiBadge, CommentReplies } from "./comment-replies";
import type { CommentReply } from "@/app/actions/documents";
import { applyCommentFilters, commentStats, DEFAULT_FILTERS, type CommentFilters } from "@/lib/comment-filters";
import { CommentFilterBar } from "./comment-filter-bar";

export type CommentItem = {
  id: string;
  body: string;
  quote?: string | null;
  resolved: boolean;
  aiGenerated?: boolean;
  suggestion?: string | null;
  suggestionMode?: "replace" | "insert_after" | null;
  replies?: CommentReply[];
  createdAt: string;
  author: string;
  authorId?: string;
  versionLabel: string | null;
};

export function Comments({
  documentId,
  versionId,
  comments,
  canResolve,
  currentUser,
}: {
  documentId: string;
  versionId: string;
  comments: CommentItem[];
  canResolve: boolean;
  /** Para os filtros "aguardando minha resposta" e "me mencionam". */
  currentUser?: { id: string; name: string };
}) {
  const [state, action, pending] = useActionState(addComment.bind(null, documentId), null);
  const [filters, setFilters] = useState<CommentFilters>(DEFAULT_FILTERS);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Clique num trecho comentado do documento: mostra o comentário correspondente.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const span = (e.target as HTMLElement).closest?.(".comments-on span[data-comment-id]");
      const id = span?.getAttribute("data-comment-id");
      if (!id) return;
      const target = comments.find((c) => c.id === id);
      if (!target) return;
      // Mostra o comentário clicado mesmo que os filtros o escondam.
      setFilters((f) => ({ ...DEFAULT_FILTERS, status: target.resolved ? "all" : "open", sort: f.sort }));
      setActiveId(id);
      requestAnimationFrame(() =>
        listRef.current?.querySelector(`[data-card-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }),
      );
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [comments]);

  function goToQuote(id: string) {
    setActiveId(id);
    const span = document.querySelector<HTMLElement>(`.comments-on span[data-comment-id="${CSS.escape(id)}"]`);
    if (!span) return toast.info("Este trecho não está na versão atual do documento.");
    span.scrollIntoView({ block: "center", behavior: "smooth" });
    span.animate([{ backgroundColor: "#f59e0b" }, { backgroundColor: "" }], { duration: 1200 });
  }

  // Link com ?comentario=<id> (vindo da aba Comentários): mostra e leva até o trecho.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("comentario");
    const target = id ? comments.find((c) => c.id === id) : null;
    if (!target) return;
    const timer = setTimeout(() => {
      setFilters({ ...DEFAULT_FILTERS, status: target.resolved ? "all" : "open" });
      setActiveId(target.id);
      const span = document.querySelector<HTMLElement>(`.comments-on span[data-comment-id="${CSS.escape(target.id)}"]`);
      (span ?? listRef.current?.querySelector(`[data-card-id="${CSS.escape(target.id)}"]`))?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 400);
    return () => clearTimeout(timer);
    // Só ao abrir a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
    else if (state && !state.ok) toast.error(state.error);
  }, [state]);

  const me = currentUser ?? { id: "", name: "" };
  const visible = useMemo(() => applyCommentFilters(comments, filters, { userId: me.id, userName: me.name }), [comments, filters, me.id, me.name]);
  const stats = commentStats(comments, me.id);
  const authors = useMemo(() => [...new Set(comments.map((c) => c.author))].sort((a, b) => a.localeCompare(b)), [comments]);
  const versions = useMemo(() => [...new Set(comments.map((c) => c.versionLabel).filter(Boolean) as string[])], [comments]);

  return (
    <div>
      <form ref={formRef} action={action} className="space-y-2 border-b border-slate-100 p-4">
        <input type="hidden" name="versionId" value={versionId} />
        <Textarea name="body" placeholder="Deixe um comentário ou sugestão de revisão... (use @Nome para avisar alguém)" rows={2} required />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={pending}>
            <MessageSquare className="h-3.5 w-3.5" /> Comentar
          </Button>
        </div>
      </form>
      {comments.length > 0 && (
        <div className="border-b border-slate-100">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 text-xs text-slate-500">
            <span>
              <strong className="text-slate-800">{stats.total}</strong> comentário(s) · {stats.open} em aberto · {stats.resolved} resolvido(s)
            </span>
            <Link href={`/documents/${documentId}/comments`} className="flex shrink-0 items-center gap-0.5 font-medium text-brand-600 hover:underline">
              Ver todos <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <CommentFilterBar filters={filters} onChange={setFilters} authors={authors} versions={versions} compact />
        </div>
      )}
      {visible.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-slate-400">{comments.length ? "Nenhum comentário com estes filtros." : "Nenhum comentário ainda."}</p>
      ) : (
        <ul ref={listRef} className="divide-y divide-slate-100">
          {visible.map((c) => (
            <li key={c.id} data-card-id={c.id} className={cn("flex gap-2.5 px-4 py-3 transition-colors", c.resolved && "opacity-60", activeId === c.id && "bg-amber-50 opacity-100")}>
              <Avatar name={c.author} className="h-6 w-6 text-[10px]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-500">
                  <span className="font-medium text-slate-800">{c.author}</span> {c.aiGenerated && <AiBadge />} ·{" "}
                  <span title={formatDateTime(c.createdAt)}>{timeAgo(c.createdAt)}</span>
                  {c.versionLabel && <span className="ml-1 rounded bg-slate-100 px-1 font-mono text-[10px]">{c.versionLabel}</span>}
                </p>
                {c.quote && (
                  <button
                    type="button"
                    onClick={() => goToQuote(c.id)}
                    title="Ir para o trecho no documento"
                    className="mt-1 line-clamp-3 w-full border-l-4 border-amber-400 py-0.5 pl-2 text-left text-xs text-slate-600 italic hover:bg-amber-50"
                  >
                    “{c.quote}”
                  </button>
                )}
                <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-700">{c.body}</p>
                {c.suggestion && (
                  <div className="mt-1.5 rounded-md bg-emerald-50 px-2 py-1.5 ring-1 ring-emerald-200">
                    <p className="text-[11px] font-semibold text-emerald-800">{c.suggestionMode === "insert_after" ? "Sugere acrescentar:" : "Sugere trocar por:"}</p>
                    <p className="text-sm whitespace-pre-wrap text-emerald-950">{c.suggestion}</p>
                    {!c.resolved && canResolve && <p className="mt-1 text-[11px] text-emerald-700">Para aplicar, abra o documento no editor e clique em “Aplicar sugestão”.</p>}
                  </div>
                )}
                {/* A página é atualizada pelo servidor depois da resposta (revalidatePath). */}
                <CommentReplies commentId={c.id} replies={c.replies ?? []} onReplied={() => {}} />
              </div>
              {canResolve && (
                <button
                  type="button"
                  title={c.resolved ? "Reabrir" : "Marcar como resolvido"}
                  onClick={() => startTransition(async () => void (await toggleCommentResolved(c.id)))}
                  className="self-start text-slate-400 hover:text-emerald-600"
                >
                  {c.resolved ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4" />}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
