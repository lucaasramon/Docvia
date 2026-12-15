"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AiStillWriting, AiThinking } from "./ai-thinking";
import { Bot, Send, Sparkles, Square, Trash2 } from "lucide-react";
import { AI_STREAM_ERROR_MARK } from "@/lib/ai-actions";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Textarea } from "./ui/form";

type Turn = { question: string; answer: string; error?: string; running?: boolean };

/** Troca [DOC-001] por links para o documento. */
function Answer({ text, docs }: { text: string; docs: { code: string; id: string }[] }) {
  const byCode = new Map(docs.map((d) => [d.code, d.id]));
  const parts = text.split(/(\[DOC-\d+\])/g);
  return (
    <p className="text-sm leading-6 whitespace-pre-wrap text-slate-700">
      {parts.map((p, i) => {
        const code = /^\[(DOC-\d+)\]$/.exec(p)?.[1];
        const id = code && byCode.get(code);
        return id ? (
          <Link key={i} href={`/documents/${id}`} className="mx-0.5 rounded bg-brand-50 px-1 font-mono text-xs text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100">
            {code}
          </Link>
        ) : (
          <span key={i}>{p}</span>
        );
      })}
    </p>
  );
}

/**
 * Conversa com a IA sobre os documentos (de um projeto inteiro ou de um documento).
 * As respostas citam os documentos usados; links levam direto a eles.
 */
export function AskAi({
  projectId,
  documentId,
  endpoint,
  docs,
  suggestions,
  placeholder,
}: {
  projectId?: string;
  documentId?: string;
  /** Rota alternativa (ex.: perguntas pelo link público); recebe só a pergunta e o histórico. */
  endpoint?: string;
  docs: { code: string; id: string }[];
  suggestions: string[];
  placeholder: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const running = turns.some((t) => t.running);
  const endRef = useRef<HTMLDivElement>(null);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || running) return;
    const history = turns.filter((t) => !t.error && t.answer).slice(-4).map((t) => ({ question: t.question, answer: t.answer.slice(0, 8000) }));
    setQuestion("");
    setTurns((list) => [...list, { question: text, answer: "", running: true }]);
    const update = (patch: Partial<Turn>) => setTurns((list) => list.map((t, i) => (i === list.length - 1 ? { ...t, ...patch } : t)));
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch(endpoint ?? "/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(endpoint ? { question: text, history } : { projectId, documentId, question: text, history }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Não foi possível perguntar à IA agora.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        const markAt = answer.indexOf(AI_STREAM_ERROR_MARK);
        update(markAt >= 0 ? { answer: answer.slice(0, markAt), error: answer.slice(markAt + AI_STREAM_ERROR_MARK.length) } : { answer });
        endRef.current?.scrollIntoView({ block: "end" });
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") update({ error: (e as Error).message });
    } finally {
      update({ running: false });
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {turns.length === 0 && (
        <div>
          <p className="mb-2 text-xs text-slate-500">Sugestões de perguntas:</p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => ask(s)}
                className="rounded-full bg-violet-50 px-2.5 py-1 text-left text-xs text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {turns.length > 0 && (
        <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
          {turns.map((t, i) => (
            <div key={i} className="space-y-2">
              <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-brand-600 px-3 py-2 text-sm text-white">{t.question}</p>
              <div className="flex gap-2">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                  <Bot className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 rounded-lg rounded-tl-sm bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                  {t.answer ? <Answer text={t.answer} docs={docs} /> : t.running && (
                    <AiThinking messages={["Lendo os documentos", "Procurando a resposta", "Organizando a resposta"]} />
                  )}
                  {t.running && t.answer && <AiStillWriting label="Ainda respondendo" />}
                  {t.error && <p className="mt-2 text-sm text-rose-700">{t.error}</p>}
                </div>
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex items-end gap-2"
      >
        <Textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={2}
          placeholder={placeholder}
          className="flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(question);
            }
          }}
        />
        {running ? (
          <Button variant="secondary" onClick={() => abortRef.current?.abort()} title="Parar">
            <Square className="h-4 w-4" />
          </Button>
        ) : (
          <Button type="submit" disabled={!question.trim()} title="Perguntar (Enter)">
            <Send className="h-4 w-4" />
          </Button>
        )}
      </form>
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>A IA responde só com base nos documentos e pode errar. Confira a fonte citada.</span>
        {turns.length > 0 && !running && (
          <button type="button" onClick={() => setTurns([])} className="flex items-center gap-1 hover:text-slate-600">
            <Trash2 className="h-3 w-3" /> Nova conversa
          </button>
        )}
      </div>
    </div>
  );
}

/** Botão que abre a conversa com a IA em um diálogo. */
export function AskAiButton(props: Parameters<typeof AskAi>[0] & { label: string; title: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { label, title, className, ...rest } = props;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("inline-flex h-9 items-center gap-2 rounded-md bg-violet-50 px-3.5 text-sm font-medium text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100", className)}
      >
        <Sparkles className="h-4 w-4" /> {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} description="Pergunte em linguagem natural. A resposta cita os documentos de onde veio." className="max-w-2xl">
        <AskAi {...rest} />
      </Dialog>
    </>
  );
}
