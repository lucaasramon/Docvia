"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { diffWords } from "diff";
import { CheckCircle2, GitCompare, Loader2, MessageSquare, PenLine, Sparkles } from "lucide-react";
import { getParagraphHistory, type ParagraphHistoryEntry } from "@/app/actions/history";
import { formatDateTime } from "@/lib/utils";
import { Dialog } from "../ui/dialog";

export type HistoryComment = {
  id: string;
  body: string;
  quote?: string | null;
  resolved: boolean;
  aiGenerated?: boolean;
  author?: string;
  createdAt?: string;
  replies?: { id: string }[];
};

const tidy = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Texto com as palavras que entraram (verde) e saíram (riscadas) em relação à versão anterior. */
function Diff({ before, after }: { before: string; after: string }) {
  return (
    <p className="text-sm leading-6 text-slate-700">
      {diffWords(before, after).map((part, i) =>
        part.added ? (
          <ins key={i} className="rounded-sm bg-emerald-100 text-emerald-900 no-underline">
            {part.value}
          </ins>
        ) : part.removed ? (
          <del key={i} className="rounded-sm bg-rose-100 text-rose-800">
            {part.value}
          </del>
        ) : (
          <span key={i}>{part.value}</span>
        ),
      )}
    </p>
  );
}

/**
 * "Por que está escrito assim?": quem escreveu o parágrafo, em qual versão, o motivo
 * informado ao publicar, como ele mudou ao longo do tempo e as conversas sobre ele.
 */
export function ParagraphHistoryDialog({
  documentId,
  text,
  comments,
  onClose,
}: {
  documentId: string;
  text: string | null;
  comments: HistoryComment[];
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<ParagraphHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  // Reinicia ao abrir para outro parágrafo (ajuste de estado durante a renderização, sem efeito).
  if (text !== loadedFor) {
    setLoadedFor(text);
    setEntries(null);
    setError(null);
  }

  useEffect(() => {
    if (!text) return;
    let cancelled = false;
    getParagraphHistory({ documentId, text }).then((res) => {
      if (cancelled) return;
      if (res.ok) setEntries(res.data ?? []);
      else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [documentId, text]);

  const paragraph = text ? tidy(text) : "";
  const related = text
    ? comments.filter((c) => {
        const q = c.quote ? tidy(c.quote.replace(/\.\.\.$/, "")) : "";
        return q.length >= 3 && (paragraph.includes(q) || q.includes(paragraph));
      })
    : [];
  const ordered = entries ? [...entries].reverse() : null; // mais recente primeiro

  return (
    <Dialog open={text !== null} onClose={onClose} title="Por que está escrito assim?" description="A história deste parágrafo: quem escreveu, quando, por quê e o que conversaram sobre ele." className="max-w-2xl">
      <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
        <blockquote className="rounded-md border-l-4 border-violet-300 bg-violet-50/60 px-3 py-2 text-sm text-slate-700">{text}</blockquote>

        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <PenLine className="h-3.5 w-3.5" /> Linha do tempo
          </h3>
          {!entries && !error && (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Procurando este parágrafo nas versões anteriores...
            </p>
          )}
          {error && <p className="text-sm text-rose-700">{error}</p>}
          {ordered && ordered.length === 0 && <p className="text-sm text-slate-500">Este parágrafo ainda não foi publicado (ou mudou demais para ser reconhecido nas versões anteriores).</p>}
          {ordered && ordered.length > 0 && (
            <ol className="relative space-y-4 border-l border-slate-200 pl-5">
              {ordered.map((e, i) => {
                const previous = ordered[i + 1];
                return (
                  <li key={e.versionId} className="relative">
                    <span className={`absolute top-1 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${e.kind === "created" ? "bg-brand-600" : "bg-violet-500"}`} />
                    <p className="text-sm text-slate-900">
                      <span className="mr-1.5 rounded bg-slate-100 px-1.5 font-mono text-xs font-semibold text-slate-700">{e.version}</span>
                      <strong>{e.kind === "created" ? "Escrito" : "Alterado"}</strong> por {e.author}
                      <span className="text-xs text-slate-500"> · {formatDateTime(e.date)}</span>
                      {i === 0 && <span className="ml-1.5 rounded-full bg-emerald-50 px-1.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">texto atual</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      <span className="text-slate-400">Motivo informado:</span> {e.changeSummary}
                    </p>
                    {previous?.text && e.text && e.kind === "changed" && (
                      <div className="mt-1.5 rounded-md bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                        <Diff before={previous.text} after={e.text} />
                      </div>
                    )}
                    {previous && (
                      <Link
                        href={`/documents/${documentId}/compare?from=${previous.versionId}&to=${e.versionId}`}
                        className="mt-1 inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"
                      >
                        <GitCompare className="h-3 w-3" /> Ver tudo o que mudou de {previous.version} para {e.version}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <MessageSquare className="h-3.5 w-3.5" /> Conversas sobre este parágrafo ({related.length})
          </h3>
          {related.length === 0 ? (
            <p className="text-sm text-slate-500">Ninguém comentou este parágrafo ainda. Selecione um trecho dele para comentar ou tirar uma dúvida.</p>
          ) : (
            <ul className="space-y-2">
              {related.map((c) => (
                <li key={c.id} className="rounded-md bg-white px-3 py-2 ring-1 ring-slate-200">
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <strong className="text-slate-800">{c.author}</strong>
                    {c.aiGenerated && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-violet-50 px-1 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-200">
                        <Sparkles className="h-2.5 w-2.5" /> IA
                      </span>
                    )}
                    {c.createdAt && <span>· {formatDateTime(c.createdAt)}</span>}
                    {c.resolved && (
                      <span className="inline-flex items-center gap-0.5 text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> resolvido
                      </span>
                    )}
                    {!!c.replies?.length && <span>· {c.replies.length} resposta(s)</span>}
                  </p>
                  {c.quote && <p className="mt-1 line-clamp-1 text-xs text-slate-400 italic">“{c.quote}”</p>}
                  <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-700">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  );
}
