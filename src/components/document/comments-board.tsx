"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Circle, CornerDownRight, MessageSquare, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { toggleCommentResolved } from "@/app/actions/documents";
import type { CommentReply } from "@/app/actions/documents";
import { applyCommentFilters, awaitingReplyFrom, commentStats, DEFAULT_FILTERS, type CommentFilters } from "@/lib/comment-filters";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import { Avatar } from "../ui/avatar";
import { Card } from "../ui/card";
import { EmptyState } from "../ui/empty-state";
import { CommentReplies } from "./comment-replies";
import { CommentFilterBar } from "./comment-filter-bar";

type Thread = {
  id: string;
  body: string;
  quote: string | null;
  suggestion: string | null;
  suggestionMode: "replace" | "insert_after" | null;
  resolved: boolean;
  aiGenerated: boolean;
  createdAt: string;
  author: string;
  authorId: string;
  versionLabel: string | null;
  replies: CommentReply[];
};

/**
 * Aba "Comentários": todas as conversas do documento numa tela só, com números,
 * atalhos ("aguardando minha resposta"), filtros e resposta direto na lista.
 */
export function CommentsBoard({
  documentId,
  comments,
  canResolve,
  currentUser,
  isDocumentOwner,
}: {
  documentId: string;
  comments: Thread[];
  canResolve: boolean;
  currentUser: { id: string; name: string };
  isDocumentOwner: boolean;
}) {
  const stats = commentStats(comments, currentUser.id);
  // Para a dona do documento, abre direto no que espera resposta (se houver).
  const [filters, setFilters] = useState<CommentFilters>(
    isDocumentOwner && stats.awaitingMe > 0 ? { ...DEFAULT_FILTERS, reply: "awaiting_me" } : DEFAULT_FILTERS,
  );
  const [, start] = useTransition();
  const visible = useMemo(() => applyCommentFilters(comments, filters, { userId: currentUser.id, userName: currentUser.name }), [comments, filters, currentUser]);
  const authors = useMemo(() => [...new Set(comments.map((c) => c.author))].sort((a, b) => a.localeCompare(b)), [comments]);
  const versions = useMemo(() => [...new Set(comments.map((c) => c.versionLabel).filter(Boolean) as string[])], [comments]);

  const shortcuts = [
    { label: "Aguardando minha resposta", value: stats.awaitingMe, f: { ...DEFAULT_FILTERS, reply: "awaiting_me" as const }, tone: "amber" },
    { label: "Sem nenhuma resposta", value: stats.unanswered, f: { ...DEFAULT_FILTERS, reply: "unanswered" as const }, tone: "rose" },
    { label: "Em aberto", value: stats.open, f: DEFAULT_FILTERS, tone: "sky" },
    { label: "Resolvidos", value: stats.resolved, f: { ...DEFAULT_FILTERS, status: "resolved" as const }, tone: "emerald" },
    { label: "Total", value: stats.total, f: { ...DEFAULT_FILTERS, status: "all" as const }, tone: "slate" },
  ];
  const isShortcut = (f: CommentFilters) => JSON.stringify({ ...f, sort: "recent" }) === JSON.stringify({ ...filters, sort: "recent" });
  const toneClass: Record<string, string> = {
    amber: "text-amber-700",
    rose: "text-rose-700",
    sky: "text-sky-700",
    emerald: "text-emerald-700",
    slate: "text-slate-800",
  };

  if (!comments.length) {
    return (
      <Card>
        <EmptyState icon={<MessageSquare className="h-5 w-5" />} title="Nenhum comentário ainda" description="Na aba Documento, selecione um trecho do texto e clique em “Comentar”." />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {shortcuts.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setFilters({ ...s.f, sort: filters.sort })}
            className={cn("rounded-xl bg-white p-3 text-left shadow-sm ring-1 transition hover:ring-brand-300", isShortcut(s.f) ? "ring-2 ring-brand-500" : "ring-slate-200")}
          >
            <span className={cn("block text-2xl font-semibold", toneClass[s.tone])}>{s.value}</span>
            <span className="block text-xs text-slate-500">{s.label}</span>
          </button>
        ))}
      </div>

      <Card className="p-3">
        <CommentFilterBar filters={filters} onChange={setFilters} authors={authors} versions={versions} />
      </Card>

      <p className="text-sm text-slate-500">
        Mostrando <strong className="text-slate-800">{visible.length}</strong> de {stats.total} comentário(s) · {stats.people} pessoa(s) participando
      </p>

      {visible.length === 0 ? (
        <Card>
          <EmptyState icon={<MessageSquare className="h-5 w-5" />} title="Nenhum comentário com estes filtros" description={filters.reply === "awaiting_me" ? "Você está em dia: nada esperando a sua resposta." : "Mude ou limpe os filtros."} />
        </Card>
      ) : (
        <ul className="space-y-3">
          {visible.map((c) => {
            const waiting = awaitingReplyFrom(c, currentUser.id) && (isDocumentOwner || c.replies.some((r) => r.authorId === currentUser.id));
            return (
              <li key={c.id}>
                <Card className={cn("p-4", c.resolved && "bg-slate-50/70", waiting && "ring-amber-300")}>
                  <div className="flex gap-3">
                    <Avatar name={c.author} className="h-8 w-8 text-xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="text-sm font-semibold text-slate-900">{c.author}</span>
                        <span title={formatDateTime(c.createdAt)}>{timeAgo(c.createdAt)}</span>
                        {c.versionLabel && <span className="rounded bg-slate-100 px-1 font-mono text-[10px]">{c.versionLabel}</span>}
                        {c.aiGenerated && (
                          <span className="flex items-center gap-0.5 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700"><Sparkles className="h-3 w-3" /> IA</span>
                        )}
                        {c.suggestion && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">Sugestão de texto</span>}
                        {c.resolved && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">Resolvido</span>}
                        {waiting && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Aguardando sua resposta</span>}
                      </div>
                      {c.quote && (
                        <Link
                          href={`/documents/${documentId}?comentario=${c.id}`}
                          title="Abrir o documento neste trecho"
                          className="mt-2 block border-l-4 border-amber-400 bg-amber-50/50 py-1 pr-2 pl-3 text-sm text-slate-600 italic hover:bg-amber-50"
                        >
                          “{c.quote}”
                          <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700 not-italic"><CornerDownRight className="h-3 w-3" /> Ver no documento</span>
                        </Link>
                      )}
                      <p className="mt-2 text-sm whitespace-pre-wrap text-slate-800">{c.body}</p>
                      {c.suggestion && (
                        <div className="mt-2 rounded-md bg-emerald-50 px-3 py-2 ring-1 ring-emerald-200">
                          <p className="text-[11px] font-semibold text-emerald-800">{c.suggestionMode === "insert_after" ? "Sugere acrescentar:" : "Sugere trocar por:"}</p>
                          <p className="text-sm whitespace-pre-wrap text-emerald-950">{c.suggestion}</p>
                        </div>
                      )}
                      <CommentReplies commentId={c.id} replies={c.replies} onReplied={() => {}} />
                    </div>
                    {canResolve && (
                      <button
                        type="button"
                        onClick={() =>
                          start(async () => {
                            const r = await toggleCommentResolved(c.id);
                            if (r && !r.ok) toast.error(r.error);
                          })
                        }
                        className={cn(
                          "flex h-8 shrink-0 items-center gap-1.5 self-start rounded-md px-2.5 text-xs font-medium ring-1",
                          c.resolved ? "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50" : "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100",
                        )}
                      >
                        {c.resolved ? <Circle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        {c.resolved ? "Reabrir" : "Resolver"}
                      </button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
