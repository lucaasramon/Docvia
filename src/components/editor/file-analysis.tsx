"use client";

import { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Check, CheckCircle2, FileSearch, FileUp, Loader2, LocateFixed, MessageSquarePlus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { addAiReviewComments } from "@/app/actions/ai";
import type { InlineComment } from "@/app/actions/documents";
import type { FileAnalysis, FileAnalysisChange } from "@/lib/file-analysis";
import { cn, formatBytes } from "@/lib/utils";
import { AiThinking } from "../ai-thinking";
import { Button } from "../ui/button";
import { Textarea } from "../ui/form";
import { applyTextChange } from "./apply-change";
import { findTextRange } from "./comment-mark";

const ACCEPT = ".pdf,.docx,.xlsx,.txt,.md,.csv,.html,.htm,.json";
const MAX_BYTES = 20 * 1024 * 1024;

const KIND_LABEL: Record<FileAnalysisChange["kind"], { label: string; className: string }> = {
  atualizacao: { label: "Atualização", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  informacao_nova: { label: "Informação nova", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  correcao: { label: "Correção", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  contradicao: { label: "Contradição", className: "bg-rose-50 text-rose-700 ring-rose-200" },
};

const EXAMPLES = ["Atualize prazos e valores conforme o arquivo", "Veja se o contrato contradiz algum requisito", "Acrescente o que faltar sobre pagamento"];

/**
 * "Analisar arquivo": a pessoa envia um arquivo (PDF, Word, Excel...) e a IA aponta o que ele muda
 * no documento em edição. Cada mudança pode ser vista no texto e aplicada ou salva como sugestão.
 */
export function FileAnalysisPanel({
  editor,
  documentId,
  versionId,
  currentUserId,
  onClose,
  onCommentsAdded,
}: {
  editor: Editor;
  documentId: string;
  versionId: string;
  currentUserId: string;
  onClose: () => void;
  onCommentsAdded: (comments: (InlineComment & { authorId: string })[]) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [instruction, setInstruction] = useState("");
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [analysis, setAnalysis] = useState<FileAnalysis | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  function pick(f: File | undefined | null) {
    if (!f) return;
    if (f.size > MAX_BYTES) return void toast.error("Arquivo grande demais (máximo de 20 MB).");
    setFile(f);
  }

  async function analyze() {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    form.set("documentId", documentId);
    form.set("instruction", instruction);
    form.set("documentText", editor.getText({ blockSeparator: "\n" }));
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    try {
      const res = await fetch("/api/ai/analyze-file", { method: "POST", body: form, signal: controller.signal });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error ?? "Não foi possível analisar o arquivo.");
      const result = data as FileAnalysis;
      setAnalysis(result);
      setSelected(new Set(result.alteracoes.map((a) => a.key)));
      setDone(new Set());
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message);
    } finally {
      if (abortRef.current === controller) setRunning(false);
    }
  }

  function close() {
    abortRef.current?.abort();
    editor.commands.setPendingComment(null);
    onClose();
  }

  /** Mostra o trecho no texto (destaque provisório + rolagem). */
  function locate(a: FileAnalysisChange) {
    const range = findTextRange(editor, a.quote);
    if (!range) return void toast.error("Este trecho não está mais no texto (talvez já tenha sido alterado).");
    editor.chain().setPendingComment(range).setTextSelection(range).scrollIntoView().run();
  }

  const pending = analysis ? analysis.alteracoes.filter((a) => selected.has(a.key) && !done.has(a.key)) : [];

  function applySelected() {
    let ok = 0;
    const applied = new Set(done);
    const missing: string[] = [];
    editor.commands.setPendingComment(null);
    // Uma por vez, recalculando a posição: cada mudança desloca o texto seguinte.
    for (const a of pending) {
      const range = findTextRange(editor, a.quote);
      if (range && applyTextChange(editor, range, a.mode, a.newText)) {
        ok++;
        applied.add(a.key);
      } else missing.push(a.key);
    }
    setDone(applied);
    if (ok) toast.success(`${ok} alteração(ões) aplicada(s) no texto. Revise e publique a nova versão.`);
    if (missing.length) toast.warning(`${missing.length} alteração(ões) não foram aplicadas: o trecho mudou ou já foi alterado por outra sugestão.`);
  }

  async function saveAsComments() {
    if (!analysis) return;
    setSaving(true);
    const located = pending.map((a) => ({ a, range: findTextRange(editor, a.quote) })).filter((x) => x.range);
    const res = await addAiReviewComments({
      documentId,
      versionId,
      source: { action: "AI_FILE_ANALYSIS", fileName: analysis.fileName },
      items: located.map(({ a, range }) => ({
        quote: editor.state.doc.textBetween(range!.from, range!.to, " "),
        body: `Do arquivo “${analysis.fileName}” — ${KIND_LABEL[a.kind].label}: ${a.reason}`,
        suggestion: a.newText,
        suggestionMode: a.mode,
      })),
    });
    setSaving(false);
    if (!res.ok || !res.data) return void toast.error(res.ok ? "Não foi possível salvar." : res.error);
    let chain = editor.chain();
    res.data.forEach((c, i) => {
      const range = (c.quote && findTextRange(editor, c.quote)) || located[i].range!;
      chain = chain.setComment(c.id, range);
    });
    chain.run();
    onCommentsAdded(res.data.map((c) => ({ ...c, authorId: currentUserId })));
    setDone((d) => new Set([...d, ...located.map((x) => x.a.key)]));
    toast.success(`${res.data.length} sugestão(ões) salvas como comentários marcados no texto.`);
  }

  const toggle = (key: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <aside className="fixed top-0 right-0 bottom-0 z-40 flex w-full max-w-[480px] flex-col bg-white shadow-2xl ring-1 ring-violet-200" aria-label="Analisar arquivo">
      <div className="flex items-start gap-2 border-b border-violet-100 bg-violet-50 px-4 py-3">
        <FileSearch className="mt-0.5 h-5 w-5 text-violet-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-violet-900">Analisar arquivo</p>
          <p className="text-xs text-violet-700">A IA lê o arquivo e aponta o que ele muda neste documento. Nada muda até você aplicar.</p>
        </div>
        <button type="button" onClick={close} className="rounded p-1 text-violet-500 hover:bg-violet-100" aria-label="Fechar">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {!analysis && (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pick(e.dataTransfer.files?.[0]);
              }}
              disabled={running}
              className={cn(
                "flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors",
                dragging ? "border-violet-400 bg-violet-50" : "border-slate-300 hover:border-violet-300 hover:bg-violet-50/50",
              )}
            >
              <FileUp className="h-8 w-8 text-violet-500" />
              {file ? (
                <span className="text-sm">
                  <strong className="text-slate-900">{file.name}</strong>
                  <span className="block text-xs text-slate-500">{formatBytes(file.size)} · clique para trocar</span>
                </span>
              ) : (
                <span className="text-sm text-slate-600">
                  <strong className="text-violet-700">Clique para escolher</strong> ou arraste o arquivo aqui
                  <span className="block text-xs text-slate-500">PDF, Word (.docx), Excel (.xlsx), TXT, Markdown, CSV ou HTML · até 20 MB</span>
                </span>
              )}
            </button>
            <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />

            <div className="space-y-1.5">
              <label htmlFor="file-instruction" className="text-sm font-medium text-slate-700">
                O que a IA deve observar? <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <Textarea id="file-instruction" value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={2} maxLength={2000} disabled={running} placeholder="Ex.: atualize os prazos conforme o contrato" />
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setInstruction(ex)} className="rounded-full bg-violet-50 px-2.5 py-1 text-left text-xs text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100">
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            {running && (
              <AiThinking
                skeleton
                className="rounded-md bg-violet-50 px-3 py-2.5 ring-1 ring-violet-200"
                messages={["Lendo o arquivo", "Comparando com o documento", "Procurando o que mudou", "Escrevendo as sugestões"]}
              />
            )}
          </>
        )}

        {analysis && (
          <>
            <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
              <p className="text-xs font-medium text-slate-500">{analysis.fileName}</p>
              <p className="text-sm text-slate-700">{analysis.resumoArquivo}</p>
              <p className="text-sm font-medium text-slate-900">{analysis.conclusao}</p>
              {analysis.cortado && <p className="text-xs text-amber-700">O arquivo é muito grande: só o começo dele foi analisado.</p>}
              {analysis.descartadas > 0 && <p className="text-xs text-slate-500">{analysis.descartadas} sugestão(ões) ignoradas por citarem um trecho que não existe no documento.</p>}
            </div>

            {analysis.alteracoes.length === 0 ? (
              <p className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-4 w-4" /> O documento já está de acordo com o arquivo: nada a mudar.
              </p>
            ) : (
              <ul className="space-y-2">
                {analysis.alteracoes.map((a) => {
                  const isDone = done.has(a.key);
                  const kind = KIND_LABEL[a.kind];
                  return (
                    <li key={a.key} className={cn("rounded-lg p-3 ring-1", isDone ? "bg-emerald-50/60 ring-emerald-200" : selected.has(a.key) ? "bg-white ring-violet-300" : "bg-slate-50 opacity-60 ring-slate-200")}>
                      <div className="flex items-start gap-2">
                        {isDone ? (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <input type="checkbox" checked={selected.has(a.key)} onChange={() => toggle(a.key)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-violet-600" aria-label="Incluir esta mudança" />
                        )}
                        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                          <div className="flex items-center gap-2">
                            <span className={cn("rounded px-1.5 text-[11px] font-medium ring-1", kind.className)}>{kind.label}</span>
                            {isDone && <span className="text-[11px] font-medium text-emerald-700">feito</span>}
                            <button type="button" onClick={() => locate(a)} className="ml-auto flex items-center gap-1 text-xs text-brand-600 hover:underline">
                              <LocateFixed className="h-3 w-3" /> Ver no texto
                            </button>
                          </div>
                          <p className="text-xs text-slate-500">{a.reason}</p>
                          {a.mode === "replace" ? (
                            <>
                              <p className="rounded bg-rose-50 px-2 py-1 text-rose-800 line-through decoration-rose-400">{a.quote}</p>
                              <p className="rounded bg-emerald-50 px-2 py-1 whitespace-pre-wrap text-emerald-900">{a.newText}</p>
                            </>
                          ) : (
                            <>
                              <p className="text-xs text-slate-500">
                                Acrescentar depois de: <span className="italic">“{a.quote}”</span>
                              </p>
                              <p className="rounded bg-emerald-50 px-2 py-1 whitespace-pre-wrap text-emerald-900">+ {a.newText}</p>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-4 py-3">
        {!analysis ? (
          <>
            <Button variant="secondary" onClick={close}>
              Cancelar
            </Button>
            <Button onClick={analyze} disabled={!file || running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {running ? "Analisando..." : "Analisar com IA"}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setAnalysis(null);
                setFile(null);
                editor.commands.setPendingComment(null);
              }}
            >
              Outro arquivo
            </Button>
            {pending.length > 0 ? (
              <>
                <Button variant="secondary" onClick={saveAsComments} disabled={saving} title="Marca os trechos e salva cada mudança como sugestão, para revisar depois ou com a equipe">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquarePlus className="h-4 w-4" />} Salvar como sugestões
                </Button>
                <Button onClick={applySelected} disabled={saving || !editor.isEditable}>
                  <Check className="h-4 w-4" /> Aplicar {pending.length} no texto
                </Button>
              </>
            ) : (
              <Button onClick={close}>Concluir</Button>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
