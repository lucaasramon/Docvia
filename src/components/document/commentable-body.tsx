"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Globe, History, Link2, Loader2, Lock, MessageSquarePlus, X } from "lucide-react";
import { toast } from "sonner";
import { addInlineComment } from "@/app/actions/documents";
import { createPassageLink } from "@/app/actions/passages";
import { getSelectionAnchor, highlightAnchor, MAX_QUOTE_CHARS, removeHighlight, type TextAnchor } from "@/lib/text-anchor";
import { Button } from "../ui/button";
import { ParagraphHistoryDialog, type HistoryComment } from "./paragraph-history";

const PENDING_ID = "__pending";
/** Blocos que podem ter histórico (os mesmos que o servidor reconhece). */
const BLOCK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, td, th, pre, blockquote";
/** Quando o bloco está dentro destes, o servidor trata o conjunto como um parágrafo só. */
const OUTER_BLOCKS = "li, td, th, blockquote";

type AnchoredComment = HistoryComment & { quotePrefix?: string | null; quoteSuffix?: string | null };

type Draft = TextAnchor & { top: number; left: number };

/** Opções do "Copiar link para este trecho". */
export type PassageLinkOptions = {
  /** Links públicos ativos do documento (rótulo já formatado). */
  publicLinks: { id: string; label: string }[];
  /** Pode criar um link público novo (editores e responsáveis). */
  canCreatePublic: boolean;
};

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Bloco "de parágrafo" que contém o nó (sobe até o item de lista, célula ou citação). */
function blockOf(node: Node | null, root: HTMLElement): HTMLElement | null {
  const el = node instanceof HTMLElement ? node : node?.parentElement;
  const block = el?.closest<HTMLElement>(BLOCK_SELECTOR);
  if (!block || !root.contains(block)) return null;
  const outer = block.parentElement?.closest<HTMLElement>(OUTER_BLOCKS);
  return outer && root.contains(outer) ? outer : block;
}

/**
 * Corpo do documento na visualização:
 * - comentários por trecho: qualquer pessoa seleciona um texto e comenta ou tira uma dúvida;
 * - "Por que está escrito assim?": o histórico de cada parágrafo (botão ao lado dele);
 * - destaque do que mudou desde a última leitura (quando `changedSinceHtml` é informado).
 * O documento não é alterado: tudo é feito no navegador, sobre o HTML publicado.
 */
export function CommentableBody({
  html,
  documentId,
  versionId,
  comments,
  changedSinceHtml,
  passageLinks,
}: {
  html: string;
  documentId: string;
  versionId: string;
  comments: AnchoredComment[];
  /** HTML da versão que a pessoa leu da última vez: blocos que não existiam nela ficam marcados. */
  changedSinceHtml?: string | null;
  passageLinks?: PassageLinkOptions;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<(Draft & { block: HTMLElement | null }) | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hoverBlock, setHoverBlock] = useState<{ el: HTMLElement; top: number } | null>(null);
  const [historyText, setHistoryText] = useState<string | null>(null);
  const [linkMenu, setLinkMenu] = useState<Draft | null>(null);

  // Destaca no texto os comentários feitos na visualização (os do editor já vêm marcados no HTML).
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    for (const c of comments) {
      if (!c.quote || (c.quotePrefix == null && c.quoteSuffix == null)) continue;
      if (el.querySelector(`span[data-comment-id="${CSS.escape(c.id)}"]`)) continue;
      highlightAnchor(el, c.id, { quote: c.quote, prefix: c.quotePrefix ?? "", suffix: c.quoteSuffix ?? "" });
    }
  }, [comments, html]);

  // Marca os blocos novos ou alterados desde a versão que a pessoa leu.
  useEffect(() => {
    const el = contentRef.current;
    if (!el || !changedSinceHtml) return;
    const old = new DOMParser().parseFromString(changedSinceHtml, "text/html");
    const known = new Set([...old.body.querySelectorAll(BLOCK_SELECTOR)].map((b) => tidy(b.textContent ?? "")));
    for (const block of el.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)) {
      if (block.querySelector(BLOCK_SELECTOR)) continue; // marca só o bloco mais interno
      const text = tidy(block.textContent ?? "");
      if (text && !known.has(text)) block.classList.add("changed-since-read");
    }
  }, [changedSinceHtml, html]);

  // Mostra o botão "Comentar" perto do trecho selecionado.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const content = contentRef.current;
        const wrapper = wrapperRef.current;
        if (!content || !wrapper) return;
        const anchor = getSelectionAnchor(content);
        if (!anchor) return setSelection(null);
        const box = wrapper.getBoundingClientRect();
        const range = window.getSelection()?.getRangeAt(0);
        setSelection({
          quote: anchor.quote,
          prefix: anchor.prefix,
          suffix: anchor.suffix,
          top: anchor.rect.bottom - box.top + 8,
          left: Math.min(Math.max(anchor.rect.left + anchor.rect.width / 2 - box.left, 200), box.width - 200),
          block: range ? blockOf(range.startContainer, content) : null,
        });
      }, 150);
    };
    document.addEventListener("selectionchange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", update);
    };
  }, []);

  // Botão de histórico na margem do parágrafo sob o mouse.
  function onMouseMove(e: React.MouseEvent) {
    const content = contentRef.current;
    const wrapper = wrapperRef.current;
    if (!content || !wrapper) return;
    if ((e.target as HTMLElement).closest("[data-history-button]")) return;
    const block = blockOf(e.target as Node, content);
    if (!block || !tidy(block.textContent ?? "")) return;
    if (hoverBlock?.el === block) return;
    const top = block.getBoundingClientRect().top - wrapper.getBoundingClientRect().top;
    setHoverBlock({ el: block, top });
  }

  const openComposer = () => {
    const content = contentRef.current;
    if (!selection || !content) return;
    if (selection.quote.length > MAX_QUOTE_CHARS) {
      toast.error(`Selecione um trecho menor (até ${MAX_QUOTE_CHARS} caracteres).`);
      return;
    }
    removeHighlight(content, PENDING_ID);
    highlightAnchor(content, PENDING_ID, selection, "comment-pending");
    setDraft(selection);
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const openLinkMenu = () => {
    if (!selection) return;
    if (selection.quote.length > MAX_QUOTE_CHARS) {
      toast.error(`Selecione um trecho menor (até ${MAX_QUOTE_CHARS} caracteres).`);
      return;
    }
    setLinkMenu(selection);
    setSelection(null);
  };

  const openHistory = (block: HTMLElement | null) => {
    const text = tidy(block?.textContent ?? "");
    if (!text) return;
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    setHistoryText(text);
  };

  const closeComposer = useCallback(() => {
    if (contentRef.current) removeHighlight(contentRef.current, PENDING_ID);
    setDraft(null);
  }, []);

  const onSent = useCallback((id: string, anchor: TextAnchor) => {
    const content = contentRef.current;
    if (content) {
      removeHighlight(content, PENDING_ID);
      highlightAnchor(content, id, anchor);
    }
    setDraft(null);
  }, []);

  return (
    <div ref={wrapperRef} className="relative" onMouseLeave={() => setHoverBlock(null)}>
      <article
        id="doc-body"
        className={`print-page mx-auto max-w-[850px] rounded-lg bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200 sm:px-16 sm:py-14 ${changedSinceHtml ? "show-changes" : ""}`}
        onMouseMove={onMouseMove}
      >
        <div ref={contentRef} className="doc-content comments-on" dangerouslySetInnerHTML={{ __html: html }} />
      </article>

      {hoverBlock && !draft && (
        <button
          type="button"
          data-history-button
          onClick={() => openHistory(hoverBlock.el)}
          className="no-print absolute left-1 z-10 hidden h-7 w-7 items-center justify-center rounded-full text-slate-300 hover:bg-violet-50 hover:text-violet-600 sm:flex"
          style={{ top: hoverBlock.top }}
          title="Por que está escrito assim? Ver o histórico deste parágrafo"
          aria-label="Histórico deste parágrafo"
        >
          <History className="h-4 w-4" />
        </button>
      )}

      {selection && !draft && !linkMenu && (
        <div className="no-print absolute z-20 -translate-x-1/2" style={{ top: selection.top, left: selection.left }}>
          <div className="pop-in relative">
            <Caret />
            <div role="toolbar" aria-label="Ações para o trecho selecionado" className="relative flex items-center gap-0.5 rounded-xl bg-white p-1 shadow-[0_10px_30px_-8px_rgb(15_23_42/0.25)] ring-1 ring-slate-200">
              <ToolbarButton icon={MessageSquarePlus} tone="amber" label="Comentar" hint="Comentar ou tirar uma dúvida sobre este trecho" onClick={openComposer} />
              {passageLinks && (
                <>
                  <span className="h-5 w-px bg-slate-200" />
                  <ToolbarButton icon={Link2} tone="sky" label="Copiar link" hint="Copiar um link que abre o documento direto neste trecho" onClick={openLinkMenu} />
                </>
              )}
              {selection.block && (
                <>
                  <span className="h-5 w-px bg-slate-200" />
                  <ToolbarButton icon={History} tone="violet" label="Histórico" hint="Por que está escrito assim? Quem escreveu este parágrafo, quando e por quê" onClick={() => openHistory(selection.block)} />
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {draft && (
        <Composer
          key={`${draft.top}-${draft.left}-${draft.quote}`}
          draft={draft}
          documentId={documentId}
          versionId={versionId}
          onCancel={closeComposer}
          onSent={onSent}
        />
      )}

      {linkMenu && passageLinks && (
        <PassageLinkMenu
          anchor={linkMenu}
          documentId={documentId}
          versionId={versionId}
          options={passageLinks}
          onClose={() => {
            setLinkMenu(null);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}

      <ParagraphHistoryDialog documentId={documentId} text={historyText} comments={comments} onClose={() => setHistoryText(null)} />
    </div>
  );
}

function Composer({
  draft,
  documentId,
  versionId,
  onCancel,
  onSent,
}: {
  draft: Draft;
  documentId: string;
  versionId: string;
  onCancel: () => void;
  onSent: (id: string, anchor: TextAnchor) => void;
}) {
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textRef.current?.focus({ preventScroll: true });
  }, []);

  const submit = () => {
    if (!body.trim() || pending) return;
    startTransition(async () => {
      const res = await addInlineComment({
        documentId,
        versionId,
        body,
        quote: draft.quote,
        prefix: draft.prefix,
        suffix: draft.suffix,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Comentário enviado. Ele aparece na lista de comentários ao lado.");
      onSent(res.data!.id, { quote: res.data!.quote ?? draft.quote, prefix: draft.prefix, suffix: draft.suffix });
    });
  };

  return (
    <div
      className="no-print absolute z-30 w-[min(360px,calc(100%-1rem))] -translate-x-1/2 rounded-lg bg-white p-3 shadow-xl ring-1 ring-slate-200"
      style={{ top: draft.top, left: draft.left }}
      role="dialog"
      aria-label="Comentar trecho"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="line-clamp-2 border-l-2 border-amber-400 pl-2 text-xs text-slate-500 italic">“{draft.quote}”</p>
        <button type="button" onClick={onCancel} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Cancelar">
          <X className="h-4 w-4" />
        </button>
      </div>
      <textarea
        ref={textRef}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
        }}
        rows={3}
        maxLength={4000}
        placeholder="Escreva sua dúvida ou sugestão sobre este trecho… (use @Nome para chamar alguém)"
        className="w-full resize-y rounded-md border border-slate-300 px-2.5 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">Ctrl+Enter envia · Esc cancela</span>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <Button type="button" size="sm" onClick={submit} disabled={pending || !body.trim()}>
            {pending ? "Enviando…" : "Enviar"}
          </Button>
        </div>
      </div>
    </div>
  );
}

const TONES = {
  amber: "bg-amber-50 text-amber-600 group-hover:bg-amber-100",
  sky: "bg-sky-50 text-sky-600 group-hover:bg-sky-100",
  violet: "bg-violet-50 text-violet-600 group-hover:bg-violet-100",
  brand: "bg-brand-50 text-brand-600 group-hover:bg-brand-100",
  slate: "bg-slate-100 text-slate-600 group-hover:bg-slate-200",
} as const;

/** Setinha apontando para o trecho selecionado (fica atrás do cartão). */
function Caret() {
  return <span aria-hidden className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[3px] bg-white ring-1 ring-slate-200" />;
}

function ToolbarButton({
  icon: Icon,
  tone,
  label,
  hint,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof TONES;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={hint}
      // Evita que o clique desfaça a seleção antes de lermos o trecho.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="group flex items-center gap-2 rounded-lg py-1 pr-3 pl-1 text-[13px] font-medium whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
    >
      <span className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${TONES[tone]}`}>
        <Icon className="h-4 w-4" />
      </span>
      {label}
    </button>
  );
}

/** Escolha do tipo de link para o trecho selecionado e cópia para a área de transferência. */
function PassageLinkMenu({
  anchor,
  documentId,
  versionId,
  options,
  onClose,
}: {
  anchor: Draft;
  documentId: string;
  versionId: string;
  options: PassageLinkOptions;
  onClose: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<{ key: string; url: string; clipboard: boolean } | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function create(key: string, target: "internal" | "public", extra: { shareLinkId?: string; createPublic?: boolean } = {}) {
    setBusy(key);
    startTransition(async () => {
      const r = await createPassageLink({
        documentId,
        versionId,
        quote: anchor.quote,
        prefix: anchor.prefix,
        suffix: anchor.suffix,
        target,
        ...extra,
      });
      setBusy(null);
      if (!r.ok) return void toast.error(r.error);
      const url = `${window.location.origin}${r.data!.path}`;
      let clipboard = true;
      try {
        await navigator.clipboard.writeText(url);
        toast.success(r.data!.createdPublicLink ? "Link público criado (válido por 30 dias) e link do trecho copiado." : "Link copiado! É só colar na tarefa.");
      } catch {
        clipboard = false;
      }
      setCopied({ key, url, clipboard });
      if (r.data!.createdPublicLink) router.refresh();
    });
  }

  const option = (key: string, opts: { icon: React.ComponentType<{ className?: string }>; tone: keyof typeof TONES; title: string; text: string; onClick: () => void }) => {
    const Icon = opts.icon;
    const done = copied?.key === key;
    return (
      <button
        key={key}
        type="button"
        disabled={!!busy}
        onClick={opts.onClick}
        className={`group flex w-full items-center gap-3 rounded-lg p-2.5 text-left ring-1 transition disabled:cursor-wait ${
          done ? "bg-emerald-50/60 ring-emerald-200" : "ring-slate-200 hover:bg-slate-50 hover:ring-slate-300"
        }`}
      >
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${TONES[opts.tone]}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-slate-800">{opts.title}</span>
          <span className="block text-xs leading-snug text-slate-500">{opts.text}</span>
        </span>
        <span className="shrink-0 text-slate-400">
          {busy === key ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : done ? (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-600"><Check className="h-4 w-4" /> Copiado</span>
          ) : (
            <Copy className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
          )}
        </span>
      </button>
    );
  };

  return (
    <div
      className="no-print absolute z-30 w-[22rem] max-w-[calc(100vw-2rem)] -translate-x-1/2"
      style={{ top: anchor.top, left: anchor.left }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="pop-in relative">
        <Caret />
        <div role="dialog" aria-label="Link para este trecho" className="relative rounded-xl bg-white p-3 shadow-[0_16px_40px_-12px_rgb(15_23_42/0.3)] ring-1 ring-slate-200">
          <div className="mb-3 flex items-start gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <Link2 className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">Link para este trecho</p>
              <p className="text-xs text-slate-500">Quem clicar abre o documento já neste ponto, destacado.</p>
            </div>
            <button type="button" onClick={onClose} className="-mt-0.5 -mr-1 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Fechar">
              <X className="h-4 w-4" />
            </button>
          </div>

          <blockquote className="mb-3 line-clamp-2 rounded-r-md border-l-2 border-sky-400 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 italic">
            {anchor.quote}
          </blockquote>

          <div className="space-y-2">
            {option("internal", {
              icon: Lock,
              tone: "slate",
              title: "Link interno",
              text: "Para a equipe. Pede login no FIEP Docs.",
              onClick: () => create("internal", "internal"),
            })}
            {options.publicLinks.map((l) =>
              option(l.id, {
                icon: Globe,
                tone: "brand",
                title: "Link público",
                text: `Abre sem login. ${l.label}`,
                onClick: () => create(l.id, "public", { shareLinkId: l.id }),
              }),
            )}
            {options.publicLinks.length === 0 &&
              (options.canCreatePublic ? (
                option("new", {
                  icon: Globe,
                  tone: "brand",
                  title: "Link público",
                  text: "Abre sem login. Cria um link válido por 30 dias, sem download (dá para desativar em “Compartilhar”).",
                  onClick: () => create("new", "public", { createPublic: true }),
                })
              ) : (
                <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                  Não há link público ativo. Peça a um editor do projeto para criar um em “Compartilhar”.
                </p>
              ))}
          </div>

          {copied && (
            <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-slate-50 p-1.5 ring-1 ring-slate-200">
              <input
                readOnly
                value={copied.url}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 bg-transparent px-1.5 font-mono text-[11px] text-slate-600 outline-none"
                aria-label="Link do trecho"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(copied.url);
                    setCopied({ ...copied, clipboard: true });
                    toast.success("Link copiado!");
                  } catch {
                    toast.error("Não foi possível copiar. Selecione o link e use Ctrl+C.");
                  }
                }}
                className="flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                {copied.clipboard ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied.clipboard ? "Copiado" : "Copiar"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
