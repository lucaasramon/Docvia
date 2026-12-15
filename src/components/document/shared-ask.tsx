"use client";

import { useState } from "react";
import { MessageCircleQuestion, X } from "lucide-react";
import { AskAi } from "../ask-ai";

/**
 * "Pergunte a este documento" na página do link público: painel lateral com a IA,
 * que responde só com o conteúdo do documento compartilhado.
 */
export function SharedAsk({ token, title, sharedBy }: { token: string; title: string; sharedBy: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="no-print fixed right-5 bottom-5 z-30 flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-xl hover:brightness-110"
        >
          <MessageCircleQuestion className="h-5 w-5" /> Pergunte a este documento
        </button>
      )}
      {open && (
        <aside
          className="no-print fixed inset-x-3 bottom-3 z-30 flex max-h-[80vh] flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-violet-200 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[420px]"
          aria-label="Pergunte a este documento"
        >
          <div className="flex items-start gap-2 border-b border-violet-100 bg-violet-50 px-4 py-3">
            <MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-violet-900">Pergunte a este documento</p>
              <p className="text-xs text-violet-700">
                A IA responde só com o que está em “{title}”. Suas perguntas ficam visíveis para {sharedBy}, que compartilhou o documento.
              </p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-violet-500 hover:bg-violet-100" aria-label="Fechar">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="overflow-y-auto p-4">
            <AskAi
              endpoint={`/api/share/${token}/ask`}
              docs={[]}
              placeholder="Ex.: Qual é o prazo? O que preciso entregar?"
              suggestions={["Resuma este documento em 5 tópicos", "Quais são os prazos e responsáveis?", "O que este documento pede de mim?"]}
            />
          </div>
        </aside>
      )}
    </>
  );
}
