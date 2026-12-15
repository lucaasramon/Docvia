"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, CheckCircle2, FileText, Loader2, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { analyzeMeeting, sendMeetingSuggestions, type MeetingAnalysis } from "@/app/actions/meeting";
import { cn } from "@/lib/utils";
import { AiThinking } from "./ai-thinking";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Input, Label, Textarea } from "./ui/form";

type Step = "input" | "review" | "done";
type Result = { minutes: { id: string; code: string } | null; documents: { id: string; code: string; title: string; count: number }[] };

const today = () => new Date().toLocaleDateString("pt-BR");

/**
 * "Da reunião para os documentos": cola a transcrição/ata, a IA descobre o que precisa mudar
 * em cada documento e envia como sugestões para os autores aplicarem (ou recusarem) uma a uma.
 */
export function MeetingImport({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("input");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [text, setText] = useState("");
  const [analysis, setAnalysis] = useState<MeetingAnalysis | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [createMinutes, setCreateMinutes] = useState(true);
  const [result, setResult] = useState<Result | null>(null);
  const [analyzing, startAnalyzing] = useTransition();
  const [sending, startSending] = useTransition();

  function reset() {
    setStep("input");
    setAnalysis(null);
    setResult(null);
    setSelected(new Set());
  }

  function close() {
    if (analyzing || sending) return;
    setOpen(false);
    if (step === "done") {
      reset();
      setTitle("");
      setText("");
      setDate(today());
    }
  }

  function analyze() {
    startAnalyzing(async () => {
      const res = await analyzeMeeting({ projectId, title, date, text });
      if (!res.ok || !res.data) return void toast.error(res.ok ? "Não foi possível analisar a reunião." : res.error);
      setAnalysis(res.data);
      setSelected(new Set(res.data.alteracoes.map((a) => a.key)));
      setStep("review");
    });
  }

  function send() {
    if (!analysis) return;
    startSending(async () => {
      const res = await sendMeetingSuggestions({
        projectId,
        meeting: { title, date, resumo: analysis.resumo, decisoes: analysis.decisoes, pendencias: analysis.pendencias },
        items: analysis.alteracoes.filter((a) => selected.has(a.key)).map(({ documentId, quote, mode, newText, reason }) => ({ documentId, quote, mode, newText, reason })),
        createMinutes,
      });
      if (!res.ok || !res.data) return void toast.error(res.ok ? "Não foi possível enviar." : res.error);
      setResult(res.data);
      setStep("done");
    });
  }

  const toggle = (key: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const byDoc = analysis
    ? Object.values(
        analysis.alteracoes.reduce<Record<string, { code: string; title: string; items: MeetingAnalysis["alteracoes"] }>>((acc, a) => {
          (acc[a.documentId] ??= { code: a.documentCode, title: a.documentTitle, items: [] }).items.push(a);
          return acc;
        }, {}),
      )
    : [];

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="text-violet-700 ring-violet-200 hover:bg-violet-50">
        <Users className="h-4 w-4" /> Reunião → documentos
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Da reunião para os documentos"
        description={
          step === "input"
            ? "Cole a transcrição ou as anotações da reunião. A IA descobre o que precisa mudar em cada documento do projeto."
            : step === "review"
              ? "Confira o que a IA encontrou e escolha o que enviar. Nada muda nos documentos agora: os autores aplicam ou recusam cada sugestão."
              : "Pronto! As sugestões foram enviadas aos documentos."
        }
        className="max-w-3xl"
      >
        {step === "input" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <div className="space-y-1">
                <Label htmlFor="meeting-title">Reunião</Label>
                <Input id="meeting-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Alinhamento com o financeiro" maxLength={200} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="meeting-date">Data</Label>
                <Input id="meeting-date" value={date} onChange={(e) => setDate(e.target.value)} maxLength={40} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="meeting-text">Transcrição ou anotações</Label>
              <Textarea
                id="meeting-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={10}
                placeholder={"Cole aqui a transcrição (Teams, Meet, Zoom) ou as anotações da reunião.\nEx.: Ana: decidimos que o pagamento também será por cartão. Bruno fica com a integração até 20/01..."}
                disabled={analyzing}
              />
              <p className="text-right text-[11px] text-slate-400">{text.length.toLocaleString("pt-BR")} / 150.000 caracteres</p>
            </div>
            {analyzing && (
              <AiThinking
                className="rounded-md bg-violet-50 px-3 py-2.5 ring-1 ring-violet-200"
                messages={["Lendo a reunião", "Separando decisões e pendências", "Comparando com os documentos do projeto", "Escrevendo as sugestões"]}
              />
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={close} disabled={analyzing}>
                Cancelar
              </Button>
              <Button onClick={analyze} disabled={analyzing || title.trim().length < 3 || text.trim().length < 80}>
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {analyzing ? "Analisando..." : "Analisar com IA"}
              </Button>
            </div>
          </div>
        )}

        {step === "review" && analysis && (
          <div className="space-y-5">
            <div className="max-h-[58vh] space-y-5 overflow-y-auto pr-1">
              <section className="space-y-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
                <p className="text-sm text-slate-800">{analysis.resumo}</p>
                {analysis.decisoes.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Decisões</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                      {analysis.decisoes.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {analysis.pendencias.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Pendências</p>
                    <ul className="mt-1 space-y-0.5 text-sm text-slate-700">
                      {analysis.pendencias.map((p) => (
                        <li key={p.tarefa}>
                          • {p.tarefa}
                          <span className="text-xs text-slate-500">
                            {" "}
                            — {p.responsavel || "sem responsável"}
                            {p.prazo ? `, até ${p.prazo}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  Mudanças sugeridas nos documentos ({selected.size} de {analysis.alteracoes.length} selecionadas)
                </p>
                {analysis.alteracoes.length === 0 && <p className="text-sm text-slate-500">A IA não encontrou nada nos documentos que precise mudar por causa desta reunião.</p>}
                {analysis.descartadas > 0 && (
                  <p className="text-xs text-slate-500">
                    {analysis.descartadas} sugestão(ões) foram ignoradas porque citavam um trecho que não existe nos documentos.
                  </p>
                )}
                {byDoc.map((doc) => (
                  <div key={doc.code} className="space-y-2">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <FileText className="h-4 w-4 text-slate-400" /> <span className="font-mono text-xs text-brand-700">{doc.code}</span> {doc.title}
                    </p>
                    {doc.items.map((a) => (
                      <label
                        key={a.key}
                        className={cn("flex cursor-pointer gap-3 rounded-lg p-3 ring-1 transition-colors", selected.has(a.key) ? "bg-white ring-violet-300" : "bg-slate-50 opacity-60 ring-slate-200")}
                      >
                        <input type="checkbox" checked={selected.has(a.key)} onChange={() => toggle(a.key)} className="mt-1 h-4 w-4 rounded border-slate-300 text-violet-600" />
                        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                          <p className="text-xs text-slate-500">{a.reason}</p>
                          {a.mode === "replace" ? (
                            <>
                              <p className="rounded bg-rose-50 px-2 py-1 text-rose-800 line-through decoration-rose-400">{a.quote}</p>
                              <p className="rounded bg-emerald-50 px-2 py-1 text-emerald-900">{a.newText}</p>
                            </>
                          ) : (
                            <>
                              <p className="text-xs text-slate-500">
                                Acrescentar depois do parágrafo: <span className="italic">“{a.quote}”</span>
                              </p>
                              <p className="rounded bg-emerald-50 px-2 py-1 text-emerald-900">+ {a.newText}</p>
                            </>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                ))}
              </section>
            </div>

            <label className="flex items-start gap-2 rounded-md bg-violet-50 px-3 py-2 text-sm text-violet-900 ring-1 ring-violet-200">
              <input type="checkbox" checked={createMinutes} onChange={(e) => setCreateMinutes(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600" />
              <span>
                Criar o documento <strong>“Ata — {title}”</strong> neste projeto, com resumo, decisões, pendências e os documentos afetados.
              </span>
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={reset} disabled={sending}>
                Voltar e ajustar
              </Button>
              <Button onClick={send} disabled={sending || (!selected.size && !createMinutes)}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {sending ? "Enviando..." : selected.size ? `Enviar ${selected.size} sugestão(ões)` : "Criar a ata"}
              </Button>
            </div>
          </div>
        )}

        {step === "done" && result && (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Os responsáveis pelos documentos foram avisados. Cada sugestão aparece marcada no texto, com o botão “Aplicar sugestão” no editor.
            </p>
            <ul className="space-y-2">
              {result.minutes && (
                <li>
                  <Link href={`/documents/${result.minutes.id}`} className="flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-900 ring-1 ring-violet-200 hover:bg-violet-100">
                    <FileText className="h-4 w-4" /> Ata criada: <span className="font-mono text-xs">{result.minutes.code}</span>
                  </Link>
                </li>
              )}
              {result.documents.map((d) => (
                <li key={d.id}>
                  <Link href={`/documents/${d.id}`} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50">
                    <span className="font-mono text-xs text-brand-700">{d.code}</span> {d.title}
                    <span className="ml-auto text-xs text-slate-500">{d.count} sugestão(ões)</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button onClick={close}>Fechar</Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
