"use client";

import { useEffect, useState } from "react";
import { Crosshair, X } from "lucide-react";
import { highlightAnchor, removeHighlight, type TextAnchor } from "@/lib/text-anchor";

const PASSAGE_ID = "__passage";
const BLOCK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, td, th, pre, blockquote";

const words = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];

/** Semelhança entre dois textos (0 a 1) pelas palavras em comum. */
function similarity(a: string, b: string) {
  const wa = words(a);
  const wb = new Map<string, number>();
  for (const w of words(b)) wb.set(w, (wb.get(w) ?? 0) + 1);
  const total = wa.length + [...wb.values()].reduce((n, v) => n + v, 0);
  if (!total) return 0;
  let common = 0;
  for (const w of wa) {
    const n = wb.get(w) ?? 0;
    if (n > 0) {
      common++;
      wb.set(w, n - 1);
    }
  }
  return (2 * common) / total;
}

/**
 * Ao abrir um link "?trecho=…": encontra o trecho no documento, destaca e rola até ele.
 * Se o texto mudou desde que o link foi criado, mostra o parágrafo mais parecido;
 * se não existe mais, avisa e mostra o trecho original.
 */
export function PassageFocus({ anchor, containerSelector }: { anchor: TextAnchor; containerSelector: string }) {
  const [state, setState] = useState<"found" | "similar" | "missing" | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const container = document.querySelector<HTMLElement>(containerSelector);
    if (!container) return;
    let target: HTMLElement | null = null;
    let result: "found" | "similar" | "missing" = "missing";

    if (highlightAnchor(container, PASSAGE_ID, anchor, "passage-focus")) {
      target = container.querySelector<HTMLElement>(`span[data-comment-id="${PASSAGE_ID}"]`);
      result = "found";
    } else {
      // Texto alterado: procura o parágrafo mais parecido com o trecho + contexto.
      const reference = `${anchor.prefix} ${anchor.quote} ${anchor.suffix}`;
      let best: { el: HTMLElement; score: number } | null = null;
      for (const block of container.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)) {
        if (block.querySelector(BLOCK_SELECTOR)) continue;
        const score = Math.max(similarity(anchor.quote, block.textContent ?? ""), similarity(reference, block.textContent ?? "") * 0.9);
        if (!best || score > best.score) best = { el: block, score };
      }
      if (best && best.score >= 0.45) {
        best.el.classList.add("passage-focus-block");
        target = best.el;
        result = "similar";
      }
    }
    // O estado vem do DOM, que só existe depois de montar: atualizamos aqui de propósito.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(result);
    const timer = setTimeout(() => target?.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
    return () => {
      clearTimeout(timer);
      removeHighlight(container, PASSAGE_ID);
      container.querySelectorAll(".passage-focus-block").forEach((el) => el.classList.remove("passage-focus-block"));
    };
  }, [anchor, containerSelector]);

  if (!state || !open) return null;

  const goTo = () =>
    document
      .querySelector(`${containerSelector} span[data-comment-id="${PASSAGE_ID}"], ${containerSelector} .passage-focus-block`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });

  return (
    <div className="no-print fixed bottom-5 left-1/2 z-40 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
      <div className="flex items-start gap-3">
        <Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
        <div className="min-w-0 flex-1">
          {state === "found" && <p>Você abriu um link para um trecho específico. Ele está destacado em azul.</p>}
          {state === "similar" && <p>O texto mudou desde que o link foi criado. Destacamos a parte mais parecida.</p>}
          {state === "missing" && <p>Este trecho não está mais no documento. Ele dizia:</p>}
          {state !== "found" && <p className="mt-1 line-clamp-3 text-xs text-slate-300 italic">“{anchor.quote}”</p>}
        </div>
        {state !== "missing" && (
          <button type="button" onClick={goTo} className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-xs font-medium hover:bg-white/20">
            Ir para o trecho
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="shrink-0 rounded p-0.5 text-slate-400 hover:text-white" aria-label="Fechar">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
