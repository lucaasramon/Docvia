"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { GitCompare, Highlighter, Sparkles, Sparkle, X } from "lucide-react";
import { toast } from "sonner";
import { summarizeChangesSince } from "@/app/actions/ai";
import { formatDateTime } from "@/lib/utils";
import { Button, buttonClass } from "../ui/button";
import { AiThinking } from "../ai-thinking";

type NewVersion = { id: string; label: string; changeSummary: string; author: string; createdAt: string };

/** Liga/desliga o destaque dos trechos novos no corpo do documento (marcados pelo CommentableBody). */
function setHighlight(on: boolean) {
  document.getElementById("doc-body")?.classList.toggle("show-changes", on);
}

/**
 * Aviso "o que mudou desde a sua última leitura": versões publicadas depois da última vez
 * que a pessoa abriu o documento, com resumo da IA e destaque dos trechos novos.
 */
export function ChangesSinceRead({
  documentId,
  readVersion,
  readAt,
  newVersions,
  latestId,
  canHighlight,
  aiEnabled,
}: {
  documentId: string;
  readVersion: { id: string; label: string };
  readAt: string;
  newVersions: NewVersion[];
  latestId: string;
  canHighlight: boolean;
  aiEnabled: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [highlight, setHighlightState] = useState(canHighlight);
  const [summary, setSummary] = useState<{ resumo: string; pontos: string[] } | null>(null);
  const [summarizing, startSummarizing] = useTransition();

  useEffect(() => setHighlight(highlight && open), [highlight, open]);

  if (!open) return null;

  function summarize() {
    startSummarizing(async () => {
      const res = await summarizeChangesSince({ documentId, fromVersionId: readVersion.id });
      if (!res.ok || !res.data) return void toast.error(res.ok ? "Não foi possível resumir." : res.error);
      setSummary(res.data);
    });
  }

  const count = newVersions.length;
  return (
    <section className="no-print mb-4 overflow-hidden rounded-lg bg-emerald-50 ring-1 ring-emerald-200" aria-label="O que mudou desde a sua última leitura">
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
          <Sparkle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-semibold text-emerald-900">
              {count === 1 ? "Este documento mudou" : `Este documento teve ${count} novas versões`} desde a sua última leitura
            </p>
            <p className="text-xs text-emerald-800">
              Você leu a {readVersion.label} em {formatDateTime(readAt)}.
              {canHighlight && " Os trechos novos ou alterados estão destacados em verde no texto."}
            </p>
          </div>

          <ul className="space-y-1 text-sm text-emerald-950">
            {newVersions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="rounded bg-white px-1.5 font-mono text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">{v.label}</span>
                <span className="min-w-0">{v.changeSummary}</span>
                <span className="text-xs text-emerald-700">
                  — {v.author}, {formatDateTime(v.createdAt)}
                </span>
              </li>
            ))}
          </ul>

          {summarizing && <AiThinking className="rounded-md bg-white/70 px-3 py-2" messages={["Comparando as versões", "Separando o que importa", "Escrevendo o resumo"]} />}
          {summary && (
            <div className="rounded-md bg-white px-3 py-2 ring-1 ring-emerald-200">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                <Sparkles className="h-3.5 w-3.5" /> Resumo da IA
              </p>
              <p className="mt-1 text-sm text-slate-800">{summary.resumo}</p>
              {summary.pontos.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                  {summary.pontos.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {aiEnabled && canHighlight && !summary && (
              <Button size="sm" variant="secondary" onClick={summarize} disabled={summarizing}>
                <Sparkles className="h-3.5 w-3.5 text-violet-600" /> Resumir as mudanças com IA
              </Button>
            )}
            {canHighlight && (
              <Button size="sm" variant="secondary" onClick={() => setHighlightState((h) => !h)}>
                <Highlighter className="h-3.5 w-3.5 text-emerald-600" /> {highlight ? "Esconder destaques" : "Destacar no texto"}
              </Button>
            )}
            <Link href={`/documents/${documentId}/compare?from=${readVersion.id}&to=${latestId}`} className={buttonClass("secondary", "sm")}>
              <GitCompare className="h-3.5 w-3.5" /> Comparar {readVersion.label} com a atual
            </Link>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-emerald-700 hover:bg-emerald-100" title="Fechar aviso">
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
